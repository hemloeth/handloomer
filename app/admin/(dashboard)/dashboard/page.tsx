"use client"

import { storeName, useReportStore } from "../report-store"
import { useEffect, useState, useRef } from "react"
import { Button } from "@/components/ui/button"
import { StatsCard } from "@/components/admin/stats-card"
import { IndianRupee, ShoppingBag, Package, Users, TrendingUp, TrendingDown, Loader2 } from "lucide-react"
import {
    ResponsiveContainer,
    AreaChart,
    Area,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    BarChart,
    Bar,
} from "recharts"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"

interface DashboardStats {
    revenue: { total: number; thisMonth: number; growth: number | null }
    byStore: {storeId:string; sales:number; orders:number; cancelled:number; returned:number; confirmedCodCollected:number; processedRefunds:number; netCollectedAmount:number}[]
    unmappedOrders: number
    unmappedAccounts: number
    financials: { capturedPrepaid:number; confirmedCodCollected:number; processedRefunds:number; codRemitted:number; codRemittancePending:number; discrepancies:number; grossOrderValue:number }
    orders: { sales:number; cancelled:number; returned:number; total: number; active: number; thisMonth: number; growth: number }
    customers: { total: number; newThisMonth: number }
    products: { total: number; lowStock: number; outOfStock: number }
}

interface RecentOrder {
    _id: string
    storeId: string
    isGuest?: boolean
    orderId: string
    status: string
    pricing: { total: number }
    createdAt: string
    user?: { name: string; email: string }
    items: any[]
}

export default function AdminDashboard() {
    const storeId = useReportStore()
    const seq = useRef(0)
    const [stats, setStats] = useState<DashboardStats | null>(null)
    const [revenueData, setRevenueData] = useState<any[]>([])
    const [salesData, setSalesData] = useState<any[]>([])
    const [recentOrders, setRecentOrders] = useState<RecentOrder[]>([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)
    const [refreshFailed, setRefreshFailed] = useState(false)

    useEffect(() => {
        fetchDashboardData()
        return () => { seq.current++ }
    }, [storeId])

    const fetchDashboardData = async () => {
        const request = ++seq.current
        setLoading(true)
        try {
            const { apiGet } = await import("@/lib/api")
            const [statsRes, revenueRes, salesRes, ordersRes] = await Promise.all([
                apiGet(`/api/admin/stats?storeId=${storeId}`),
                apiGet(`/api/admin/revenue-chart?storeId=${storeId}`),
                apiGet(`/api/admin/sales-chart?storeId=${storeId}`),
                apiGet(`/api/admin/recent-orders?storeId=${storeId}`),
            ])
            if (request !== seq.current) return
            if ([statsRes,revenueRes,salesRes,ordersRes].some(x => !x.success || x.storeId !== storeId)
                || ordersRes.orders.some((o:RecentOrder) => storeId !== "all" && o.storeId !== storeId))
                throw new Error("Unable to verify the selected store.")
            setStats(statsRes.stats)
            setError(null)
            setRefreshFailed(false)
            if (revenueRes.success) setRevenueData(revenueRes.chartData)
            if (salesRes.success) setSalesData(salesRes.chartData)
            if (ordersRes.success) setRecentOrders(ordersRes.orders)

        } catch (err: any) {
            if (request !== seq.current) return
            const msg = err?.message || "Failed to load dashboard"
            if (stats === null) setError(msg)
            else setRefreshFailed(true)
            console.error("Failed to load dashboard:", err)
        } finally {
            if (request === seq.current) setLoading(false)
        }
    }

    const formatCurrency = (value: number) =>
        Number.isFinite(value) ? `₹${value.toLocaleString("en-IN", {minimumFractionDigits:2,maximumFractionDigits:2})}` : "Unavailable"

    const getStatusColor = (status: string) => {
        switch (status) {
            case "delivered": return "text-green-600"
            case "shipped": case "in_transit": return "text-blue-600"
            case "cancelled": return "text-red-600"
            default: return "text-yellow-600"
        }
    }

    const formatStatus = (s: string) =>
        s.replace(/_/g, " ").replace(/\b\w/g, l => l.toUpperCase())

    if (loading && !stats) {
        return (
            <div className="flex items-center justify-center h-64">
                <Loader2 className="w-8 h-8 animate-spin text-primary" />
            </div>
        )
    }

    if (error && stats === null) {
        return (
            <div className="flex flex-col items-center justify-center h-64 text-center gap-3">
                <p>Unable to load dashboard data.</p>
                <p className="text-sm text-muted-foreground">{error}</p>
                <Button onClick={() => { setLoading(true); setError(null); fetchDashboardData() }}>Retry</Button>
            </div>
        )
    }

    return (
        <div className="space-y-6">
            <div>
                <div className="flex items-center gap-3">
                    <h2 className="text-3xl font-bold tracking-tight text-primary font-serif">Dashboard</h2>
                    {loading && stats && <span className="text-xs text-muted-foreground flex items-center gap-1.5 bg-muted px-2 py-0.5 rounded"><Loader2 className="w-3.5 h-3.5 animate-spin text-primary" /> Updating…</span>}
                </div>
                {refreshFailed && <p className="text-xs text-amber-600 mt-1">Refresh failed — showing last known values.</p>}
                <p className="text-muted-foreground">
                    {storeName(storeId)} · Order dates in India time. Refunds update the original order period.
                </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <StatsCard
                    title="Net collected"
                    value={formatCurrency(stats?.revenue.total || 0)}
                    description={formatCurrency(stats?.revenue.thisMonth || 0) + " from this month's orders"}
                    icon={IndianRupee}
                />
                <StatsCard
                    title="Orders"
                    value={String(stats?.orders.total || 0)}
                    description={`${stats?.orders.active || 0} active orders`}
                    icon={ShoppingBag}
                />
                <StatsCard
                    title="Customers"
                    value={String(stats?.customers.total || 0)}
                    description={`+${stats?.customers.newThisMonth || 0} this month`}
                    icon={Users}
                />
                <StatsCard
                    title="Shared products"
                    value={String(stats?.products.total || 0)}
                    description={`${stats?.products.lowStock || 0} low stock · ${stats?.products.outOfStock || 0} out`}
                    icon={Package}
                />
            </div>

            {storeId === "all" && stats?.byStore && (
                <Card>
                    <CardHeader><CardTitle>Store comparison</CardTitle></CardHeader>
                    <CardContent className="overflow-x-auto">
                        <table className="w-full text-right text-sm tabular-nums whitespace-nowrap">
                            <thead className="text-xs text-muted-foreground">
                                <tr>{["Store","Orders","Sales","Cancelled","Returned","COD collected","Refunds","Net collected"].map((label,i) =>
                                    <th key={label} scope="col" className={"pb-2 font-medium " + (i ? "pl-5" : "text-left")}>{label}</th>)}</tr>
                            </thead>
                            <tbody>{stats.byStore.map(row => (
                                <tr key={row.storeId} className="border-t">
                                    <th scope="row" className="py-3 text-left font-medium">{storeName(row.storeId)}</th>
                                    {[row.orders,row.sales,row.cancelled,row.returned,formatCurrency(row.confirmedCodCollected),
                                      formatCurrency(row.processedRefunds),formatCurrency(row.netCollectedAmount)].map((value,i) =>
                                        <td className={"pl-5 " + (i === 6 ? "font-semibold" : "")} key={i}>{value}</td>)}
                                </tr>
                            ))}</tbody>
                        </table>
                    </CardContent>
                </Card>
            )}
            {stats && (stats.unmappedAccounts > 0 || stats.unmappedOrders > 0) && (
                <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
                    Excluded pending store review: {stats.unmappedOrders} orders and {stats.unmappedAccounts} accounts.
                </p>
            )}
            {stats && (
                <Card>
                    <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
                        <CardTitle>Sales and collections</CardTitle>
                        <Button variant="outline" size="sm" disabled={loading} onClick={fetchDashboardData}>Refresh</Button>
                    </CardHeader>
                    <CardContent>
                        <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-5">
                            {[
                                ["Sales",stats.orders.sales],["Cancellations",stats.orders.cancelled],
                                ["Returns",stats.orders.returned],["Prepaid captured",formatCurrency(stats.financials.capturedPrepaid)],
                                ["Refunds processed",formatCurrency(stats.financials.processedRefunds)],
                                ["COD collected",formatCurrency(stats.financials.confirmedCodCollected)],
                                ["COD remitted",formatCurrency(stats.financials.codRemitted)],
                                ["Awaiting remittance",formatCurrency(stats.financials.codRemittancePending)],
                                ["COD discrepancies",stats.financials.discrepancies],
                                ["Gross order value",formatCurrency(stats.financials.grossOrderValue)],
                            ].map(([label,value]) => <div key={label} className="border-l-2 border-primary/30 pl-3">
                                <dt className="text-xs text-muted-foreground">{label}</dt>
                                <dd className="mt-1 text-lg font-semibold tabular-nums">{value}</dd>
                            </div>)}
                        </dl>
                        <p className="mt-4 text-xs text-muted-foreground">
                            Net collected includes prepaid and confirmed COD, less processed refunds. Sales exclude cancellations, returns and orders with no net collection. Gross order value excludes cancellations.
                        </p>
                    </CardContent>
                </Card>
            )}

            <div className="grid gap-4 grid-cols-1 lg:grid-cols-7">
                <Card className="lg:col-span-4">
                    <CardHeader>
                        <CardTitle>Net collections</CardTitle>
                        <CardDescription>
                            By order month over the last 12 months.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="pl-2">
                        <ResponsiveContainer width="100%" height={350}>
                            <AreaChart data={revenueData}>
                                <defs>
                                    <linearGradient id="colorTotal" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="5%" stopColor="#8B7355" stopOpacity={0.3} />
                                        <stop offset="95%" stopColor="#8B7355" stopOpacity={0} />
                                    </linearGradient>
                                </defs>
                                <XAxis
                                    dataKey="name"
                                    stroke="#888888"
                                    fontSize={12}
                                    tickLine={false}
                                    axisLine={false}
                                />
                                <YAxis
                                    stroke="#888888"
                                    fontSize={12}
                                    tickLine={false}
                                    axisLine={false}
                                    tickFormatter={(value) => `₹${value}`}
                                />
                                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5DED6" />
                                <Tooltip
                                    formatter={(value: number) => [`₹${value.toLocaleString("en-IN")}`, "Net collected"]}
                                />
                                <Area
                                    type="monotone"
                                    dataKey="total"
                                    stroke="#8B7355"
                                    strokeWidth={2}
                                    fillOpacity={1}
                                    fill="url(#colorTotal)"
                                />
                            </AreaChart>
                        </ResponsiveContainer>
                    </CardContent>
                </Card>
                <Card className="lg:col-span-3">
                    <CardHeader>
                        <CardTitle>Recent Sales</CardTitle>
                        <CardDescription>
                            Sales volume for the last 7 days.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <ResponsiveContainer width="100%" height={350}>
                            <BarChart data={salesData}>
                                <XAxis
                                    dataKey="name"
                                    stroke="#888888"
                                    fontSize={12}
                                    tickLine={false}
                                    axisLine={false}
                                />
                                <Bar
                                    dataKey="sales"
                                    fill="#C4A77D"
                                    radius={[4, 4, 0, 0]}
                                    className="fill-primary"
                                />
                                <Tooltip cursor={{ fill: 'transparent' }} />
                            </BarChart>
                        </ResponsiveContainer>
                    </CardContent>
                </Card>
            </div>

            {/* Recent Orders */}
            {recentOrders.length > 0 && (
                <Card>
                    <CardHeader>
                        <CardTitle>Recent Orders</CardTitle>
                        <CardDescription>Latest 5 orders placed on your store.</CardDescription>
                    </CardHeader>
                    <CardContent>
                        <div className="space-y-4">
                            {recentOrders.map((order) => (
                                <div key={order._id} className="flex items-center justify-between py-3 border-b border-border last:border-0">
                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center gap-3">
                                            <span className="font-mono text-xs text-muted-foreground">{order.orderId}</span>
                                            <span className={`text-xs font-medium ${getStatusColor(order.status)}`}>
                                                {formatStatus(order.status)}
                                            </span>
                                        </div>
                                        <div className="text-sm text-muted-foreground mt-1">
                                            {storeName(order.storeId)} · {order.user?.name || (order.isGuest ? "Guest" : "Account unavailable")} · {order.items.length} item{order.items.length > 1 ? "s" : ""}
                                        </div>
                                    </div>
                                    <div className="text-right">
                                        <div className="font-semibold">{formatCurrency(order.pricing?.total)}</div>
                                        <div className="text-xs text-muted-foreground">
                                            {new Date(order.createdAt).toLocaleDateString("en-IN", {timeZone:"Asia/Kolkata"})}
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </CardContent>
                </Card>
            )}
        </div>
    )
}
