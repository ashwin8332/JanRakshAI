"use client"

import React, { useEffect, useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { ArrowRight, Menu, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { ThemeToggle } from "@/components/theme-toggle"
import { getSession, homeFor } from "@/lib/auth"
import { cn } from "@/lib/utils"

const NAV = [
  { href: "/", label: "Home" },
  { href: "/about", label: "About" },
  { href: "/events", label: "Events" },
  { href: "/contact", label: "Contact" },
  { href: "/request", label: "Request access" },
]

/**
 * Public site header. `overlay` renders it transparent (light text) on top of
 * the landing hero until the page is scrolled; elsewhere it is always solid.
 */
export default function SiteHeader({ overlay = false }: { overlay?: boolean }) {
  const pathname = usePathname()
  const [scrolled, setScrolled] = useState(false)
  const [open, setOpen] = useState(false)
  const [appHref, setAppHref] = useState<string | null>(null)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24)
    onScroll()
    window.addEventListener("scroll", onScroll, { passive: true })
    return () => window.removeEventListener("scroll", onScroll)
  }, [])

  useEffect(() => {
    const s = getSession()
    setAppHref(s ? homeFor(s.user.role) : null)
  }, [])

  useEffect(() => setOpen(false), [pathname])

  const transparent = overlay && !scrolled && !open
  const linkCls = (active: boolean) =>
    cn(
      "rounded-lg px-3 py-2 text-sm font-medium transition-colors",
      transparent
        ? active ? "text-white" : "text-white/75 hover:bg-white/10 hover:text-white"
        : active ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-secondary hover:text-foreground",
    )

  return (
    <header
      className={cn(
        "fixed inset-x-0 top-0 z-50 transition-all duration-300",
        transparent ? "bg-transparent" : "border-b border-border bg-background/85 shadow-sm backdrop-blur-xl",
      )}
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:h-[72px] lg:px-8">
        <Link href="/" className="group flex min-w-0 items-center gap-3" aria-label="JanRakshAI home">
          <span className="relative h-10 w-10 shrink-0 overflow-hidden rounded-full shadow-md ring-2 ring-orange-400/60 transition group-hover:ring-orange-400">
            <img src="/logo.svg" alt="" className="h-full w-full object-cover" />
          </span>
          <span className="min-w-0">
            <span className={cn("block truncate text-lg font-bold tracking-tight", transparent ? "text-white" : "text-foreground")}>
              JanRaksh<span className="text-orange-500">AI</span>
            </span>
            <span className={cn("hidden text-[10px] font-medium uppercase tracking-[0.18em] sm:block", transparent ? "text-white/60" : "text-muted-foreground")}>
              Smart Safety Intelligence
            </span>
          </span>
        </Link>

        <nav className="hidden items-center gap-1 lg:flex" aria-label="Main">
          {NAV.map((item) => (
            <Link key={item.href} href={item.href} className={linkCls(pathname === item.href)} aria-current={pathname === item.href ? "page" : undefined}>
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-1 sm:gap-2">
          <ThemeToggle className={transparent ? "text-white hover:bg-white/10 hover:text-white" : undefined} />
          <Button asChild className="hidden bg-orange-500 text-white shadow-lg shadow-orange-500/25 hover:bg-orange-600 sm:inline-flex">
            <Link href={appHref ?? "/login"}>
              {appHref ? "Open app" : "Sign in"} <ArrowRight className="ml-1 h-4 w-4" />
            </Link>
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className={cn("lg:hidden", transparent && "text-white hover:bg-white/10 hover:text-white")}
            onClick={() => setOpen((v) => !v)}
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </Button>
        </div>
      </div>

      {open && (
        <div className="border-t border-border bg-background/95 backdrop-blur-xl lg:hidden">
          <nav className="mx-auto max-w-7xl space-y-1 px-4 py-4" aria-label="Mobile">
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "block rounded-lg px-3 py-3 text-base font-medium",
                  pathname === item.href ? "bg-primary/10 text-primary" : "text-foreground hover:bg-secondary",
                )}
              >
                {item.label}
              </Link>
            ))}
            <Button asChild className="mt-3 w-full bg-orange-500 text-white hover:bg-orange-600">
              <Link href={appHref ?? "/login"}>{appHref ? "Open app" : "Sign in"}</Link>
            </Button>
          </nav>
        </div>
      )}
    </header>
  )
}
