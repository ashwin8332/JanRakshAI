"use client"

import React, { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { Bell, ChevronsLeft, ChevronsRight, LogOut, Menu, Shield, type LucideIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { ThemeToggle } from "@/components/theme-toggle"
import { alertsAPI, authAPI } from "@/lib/api"
import { clearSession, homeFor, initials, updateSessionUser, useSession, type UserRole } from "@/lib/auth"
import { cn } from "@/lib/utils"

export interface NavItem {
  href: string
  label: string
  icon: LucideIcon
}

interface AppShellProps {
  children: React.ReactNode
  title: string
  subtitle: string
  nav: NavItem[]
  /** Role required to view this area. Admins may also view the patrol area. */
  role: UserRole
  alertsHref: string
  /** Show a bottom tab bar on small screens (field / patrol use) */
  bottomNav?: boolean
}

const COLLAPSE_KEY = "janrakshai.sidebarCollapsed"

export default function AppShell({ children, title, subtitle, nav, role, alertsHref, bottomNav }: AppShellProps) {
  const pathname = usePathname()
  const router = useRouter()
  const session = useSession()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const [alertCount, setAlertCount] = useState<number | null>(null)

  const allowed = !!session && (role === "OFFICER" || session.user.role === "ADMIN")

  // Guard: redirect to login (or the user's own area) when not allowed here
  useEffect(() => {
    if (session === undefined) return
    if (!session) {
      router.replace(`/login?next=${encodeURIComponent(pathname)}`)
    } else if (!allowed) {
      router.replace(homeFor(session.user.role))
    }
  }, [session, allowed, pathname, router])

  // Re-validate the session with the server once per visit (catches revoked accounts)
  useEffect(() => {
    if (!allowed) return
    authAPI.me().then(updateSessionUser).catch(() => undefined)
  }, [allowed])

  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem(COLLAPSE_KEY) === "1")
    } catch {
      // ignore
    }
  }, [])

  const toggleCollapsed = () => {
    setCollapsed((c) => {
      try {
        localStorage.setItem(COLLAPSE_KEY, c ? "0" : "1")
      } catch {
        // ignore
      }
      return !c
    })
  }

  const loadAlerts = useCallback(() => {
    alertsAPI.getCounts().then((c) => setAlertCount(c?.unacknowledged ?? 0)).catch(() => undefined)
  }, [])

  useEffect(() => {
    if (!allowed) return
    loadAlerts()
    const id = setInterval(loadAlerts, 60_000)
    return () => clearInterval(id)
  }, [allowed, loadAlerts, pathname])

  useEffect(() => setMobileOpen(false), [pathname])

  const root = nav[0]?.href
  const isActive = (href: string) => (href === root ? pathname === href : pathname.startsWith(href))

  const signOut = () => {
    clearSession()
    router.replace("/login")
  }

  if (!allowed) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-3 text-muted-foreground">
          <Shield className="h-8 w-8 animate-pulse text-primary" />
          <p className="text-sm">Checking your session…</p>
        </div>
      </div>
    )
  }

  const user = session.user
  const NavLinks = ({ compact = false }: { compact?: boolean }) => (
    <nav className="flex flex-col gap-1" aria-label="Main navigation">
      {nav.map((item) => {
        const active = isActive(item.href)
        return (
          <Link
            key={item.href}
            href={item.href}
            title={compact ? item.label : undefined}
            aria-current={active ? "page" : undefined}
            className={cn(
              "group flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
              compact && "justify-center px-0",
              active
                ? "bg-primary/15 text-primary"
                : "text-muted-foreground hover:bg-secondary hover:text-foreground",
            )}
          >
            <item.icon className={cn("h-5 w-5 shrink-0", active && "text-primary")} />
            {!compact && <span className="truncate">{item.label}</span>}
          </Link>
        )
      })}
    </nav>
  )

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="fixed inset-x-0 top-0 z-40 h-16 border-b border-border bg-card/80 backdrop-blur-xl">
        <div className="flex h-full items-center justify-between gap-3 px-3 sm:px-5">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </Button>
            <Link href={root} className="flex min-w-0 items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary shadow-lg shadow-primary/20">
                <Shield className="h-5 w-5 text-primary-foreground" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-base font-bold tracking-tight text-foreground">
                  JanRaksh<span className="text-orange-400">AI</span>
                </p>
                <p className="truncate text-[10px] font-medium uppercase tracking-wider text-muted-foreground">{subtitle}</p>
              </div>
            </Link>
          </div>

          <div className="flex items-center gap-1 sm:gap-2">
            <ThemeToggle />
            <Button variant="ghost" size="icon" asChild className="relative" aria-label="Alerts">
              <Link href={alertsHref}>
                <Bell className="h-5 w-5" />
                {!!alertCount && alertCount > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold text-white">
                    {alertCount > 99 ? "99+" : alertCount}
                  </span>
                )}
              </Link>
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="flex items-center gap-3 rounded-xl px-2 py-1.5 transition-colors hover:bg-secondary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">
                    {initials(user)}
                  </span>
                  <span className="hidden text-left md:block">
                    <span className="block max-w-[160px] truncate text-sm font-semibold text-foreground">
                      {user.name || user.email}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {user.rank || (user.role === "ADMIN" ? "Administrator" : "Officer")}
                    </span>
                  </span>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-60">
                <DropdownMenuLabel className="font-normal">
                  <p className="truncate text-sm font-semibold">{user.name || "Signed in"}</p>
                  <p className="truncate text-xs text-muted-foreground">{user.email}</p>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                {user.role === "ADMIN" && (
                  <>
                    <DropdownMenuItem asChild>
                      <Link href={role === "ADMIN" ? "/patrol" : "/admin"}>
                        {role === "ADMIN" ? "Open patrol view" : "Open command center"}
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                      <Link href="/admin/settings">Settings</Link>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                  </>
                )}
                <DropdownMenuItem onSelect={signOut} className="text-destructive focus:text-destructive">
                  <LogOut className="mr-2 h-4 w-4" /> Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </header>

      {/* Desktop sidebar */}
      <aside
        className={cn(
          "fixed bottom-0 left-0 top-16 z-30 hidden flex-col border-r border-border bg-card/60 backdrop-blur-xl transition-[width] duration-200 lg:flex",
          collapsed ? "w-[72px]" : "w-60",
        )}
      >
        <div className="flex-1 overflow-y-auto p-3">
          {!collapsed && (
            <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{title}</p>
          )}
          <NavLinks compact={collapsed} />
        </div>
        <button
          onClick={toggleCollapsed}
          className="flex items-center justify-center gap-2 border-t border-border p-3 text-xs text-muted-foreground transition-colors hover:text-foreground"
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {collapsed ? <ChevronsRight className="h-4 w-4" /> : <><ChevronsLeft className="h-4 w-4" /> Collapse</>}
        </button>
      </aside>

      {/* Mobile navigation */}
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="w-72 p-0">
          <SheetHeader className="border-b border-border p-4">
            <SheetTitle className="text-left">{title}</SheetTitle>
          </SheetHeader>
          <div className="p-3">
            <NavLinks />
          </div>
          <div className="absolute inset-x-0 bottom-0 border-t border-border p-3">
            <Button variant="ghost" className="w-full justify-start text-destructive" onClick={signOut}>
              <LogOut className="mr-2 h-4 w-4" /> Sign out
            </Button>
          </div>
        </SheetContent>
      </Sheet>

      <main
        className={cn(
          "pt-16 transition-[padding] duration-200",
          collapsed ? "lg:pl-[72px]" : "lg:pl-60",
          bottomNav ? "pb-20 lg:pb-6" : "pb-6",
        )}
      >
        <div className="mx-auto w-full max-w-[1600px]">{children}</div>
      </main>

      {bottomNav && (
        <nav
          className="fixed inset-x-0 bottom-0 z-40 grid border-t border-border bg-card/90 backdrop-blur-xl lg:hidden"
          style={{ gridTemplateColumns: `repeat(${nav.length}, minmax(0, 1fr))`, paddingBottom: "env(safe-area-inset-bottom)" }}
          aria-label="Quick navigation"
        >
          {nav.map((item) => {
            const active = isActive(item.href)
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex flex-col items-center gap-1 py-2 text-[10px] font-medium",
                  active ? "text-primary" : "text-muted-foreground",
                )}
              >
                <item.icon className="h-5 w-5" />
                <span className="truncate">{item.label}</span>
              </Link>
            )
          })}
        </nav>
      )}
    </div>
  )
}
