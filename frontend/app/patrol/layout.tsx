"use client"

import React from "react"
import { AlertTriangle, FileText, History, LayoutDashboard, Navigation, Video } from "lucide-react"
import AppShell, { type NavItem } from "@/components/app-shell"

const navItems: NavItem[] = [
  { href: "/patrol", label: "Home", icon: LayoutDashboard },
  { href: "/patrol/routes", label: "Route", icon: Navigation },
  { href: "/patrol/fir", label: "FIR", icon: FileText },
  { href: "/patrol/alerts", label: "Alerts", icon: AlertTriangle },
  { href: "/patrol/bodycam", label: "Bodycam", icon: Video },
  { href: "/patrol/history", label: "History", icon: History },
]

export default function PatrolLayout({ children }: { children: React.ReactNode }) {
  return (
    <AppShell title="Patrol Unit" subtitle="Patrol Unit" nav={navItems} role="OFFICER" alertsHref="/patrol/alerts" bottomNav>
      {children}
    </AppShell>
  )
}
