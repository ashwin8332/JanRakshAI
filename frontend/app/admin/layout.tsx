"use client"

import React from "react"
import { Activity, Bell, Car, FileText, LayoutDashboard, MapPin, Radio, Settings, Users } from "lucide-react"
import AppShell, { type NavItem } from "@/components/app-shell"

const navItems: NavItem[] = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard },
  { href: "/admin/fir", label: "FIRs", icon: FileText },
  { href: "/admin/hotspots", label: "Hotspots", icon: MapPin },
  { href: "/admin/patrols", label: "Patrols", icon: Car },
  { href: "/admin/officers", label: "Officers", icon: Users },
  { href: "/admin/monitoring", label: "Monitoring", icon: Radio },
  { href: "/admin/crowd", label: "Crowd AI", icon: Activity },
  { href: "/admin/complaints", label: "Complaints & Alerts", icon: Bell },
  { href: "/admin/settings", label: "Settings", icon: Settings },
]

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <AppShell title="Command Center" subtitle="Admin Portal" nav={navItems} role="ADMIN" alertsHref="/admin/complaints">
      {children}
    </AppShell>
  )
}
