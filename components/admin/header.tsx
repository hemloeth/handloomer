"use client"

import Link from "next/link"
import { User, Menu } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { apiPost, clearAdminSessionMarker } from "@/lib/api"
import { toast } from "sonner"

interface AdminHeaderProps {
    onMenuClick: () => void
}

export function AdminHeader({ onMenuClick }: AdminHeaderProps) {
    // Backend logout first (revokes session + clears HttpOnly cookie), then local.
    const handleLogout = async () => {
        try {
            await apiPost("/api/admin-auth/logout", {})
            clearAdminSessionMarker()
            window.location.href = "/admin"
        } catch {
            toast.error("Could not sign out. Please retry.")
        }
    }

    return (
        <header className="flex h-16 items-center gap-4 border-b bg-background px-3 md:px-4">
            {/* Mobile menu trigger */}
            <Button variant="ghost" size="icon" className="lg:hidden -ml-2" onClick={onMenuClick}>
                <Menu className="h-5 w-5" />
                <span className="sr-only">Toggle Menu</span>
            </Button>
            
            <div className="flex flex-1 items-center gap-4">
                <Link href="/admin/dashboard" className="flex items-center gap-2 font-semibold">
                    <span className="text-xl font-serif text-primary">The Handloomer</span>
                    <span className="hidden sm:inline text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">Admin</span>
                </Link>
            </div>
            <div className="flex items-center gap-2 md:gap-4">
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full border bg-muted cursor-pointer">
                            <User className="h-4 w-4" />
                            <span className="sr-only">Toggle user menu</span>
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                        <DropdownMenuLabel>My Account</DropdownMenuLabel>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem onClick={() => window.open("/contact", "_blank")} className="cursor-pointer">
                            Support
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem onClick={handleLogout} className="text-destructive font-medium cursor-pointer">
                            Logout
                        </DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>
            </div>
        </header>
    )
}
