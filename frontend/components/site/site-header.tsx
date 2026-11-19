"use client"

import React, { useEffect, useState } from "react"
import { usePathname } from "next/navigation"
import { ArrowRight, Menu } from "lucide-react"
import { HStack } from "@astryxdesign/core/Stack"
import { Button } from "@astryxdesign/core/Button"
import { Icon } from "@astryxdesign/core/Icon"
import { Link } from "@astryxdesign/core/Link"
import { DropdownMenu } from "@astryxdesign/core/DropdownMenu"
import { TopNavItem } from "@astryxdesign/core/TopNav"
import { Brand } from "@/components/brand"
import { ThemeToggle } from "@/components/theme-toggle"
import { getSession, homeFor } from "@/lib/auth"

const NAV = [
  { href: "/", label: "Home" },
  { href: "/about", label: "About" },
  { href: "/events", label: "Events" },
  { href: "/contact", label: "Contact" },
  { href: "/request", label: "Request access" },
]

/** Public site header: brand, page links, appearance, and sign-in. */
export default function SiteHeader(_props: { overlay?: boolean }) {
  const pathname = usePathname()
  const [appHref, setAppHref] = useState<string | null>(null)
  useEffect(() => {
    const s = getSession()
    setAppHref(s ? homeFor(s.user.role) : null)
  }, [])

  return (
    <HStack
      as="header"
      gap={4}
      hAlign="between"
      vAlign="center"
      className="sticky top-0 z-50 h-16 border-b border-border bg-surface px-4 sm:px-6 lg:px-8"
    >
      <Link href="/" aria-label="JanRakshAI home" isStandalone>
        <Brand />
      </Link>
      <HStack as="nav" aria-label="Main" gap={1} vAlign="center" className="hidden lg:flex">
        {NAV.map((item) => (
          <TopNavItem key={item.href} href={item.href} label={item.label} isSelected={pathname === item.href} />
        ))}
      </HStack>
      <HStack gap={1} vAlign="center">
        <ThemeToggle />
        <Button
          label={appHref ? "Open app" : "Sign in"}
          variant="primary"
          size="sm"
          href={appHref ?? "/login"}
          endContent={<Icon icon={ArrowRight} size="sm" />}
          className="hidden sm:inline-flex"
        />
        <DropdownMenu
          hasChevron={false}
          alignment="end"
          button={{ label: "Menu", variant: "ghost", isIconOnly: true, icon: <Icon icon={Menu} size="sm" />, className: "lg:hidden" }}
          items={[
            ...NAV.map((item) => ({ id: item.href, label: item.label, href: item.href })),
            { type: "divider" as const },
            { id: "app", label: appHref ? "Open app" : "Sign in", href: appHref ?? "/login" },
          ]}
        />
      </HStack>
    </HStack>
  )
}
