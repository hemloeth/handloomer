"use client"

import { useReportStore } from "../report-store"
import { useAdminOrders } from "./use-admin-orders"
import { AdminOrdersView } from "./orders-view"

export default function AdminOrdersPage() {
  const storeId = useReportStore()
  const ctrl = useAdminOrders({ storeId })
  return <AdminOrdersView controller={ctrl} />
}
