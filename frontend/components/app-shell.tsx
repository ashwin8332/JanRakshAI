"use client"

import React, { useCallback, useEffect, useState } from "react"
import { usePathname, useRouter } from "next/navigation"
import { Bell, LogOut, Repeat, Settings, type LucideIcon } from "lucide-react"
import { AppShell as AxAppShell } from "@astryxdesign/core/AppShell"
import { TopNav, TopNavHeading } from "@astryxdesign/core/TopNav"
import { SideNav, SideNavItem, SideNavSection } from "@astryxdesign/core/SideNav"
import { HStack, VStack } from "@astryxdesign/core/Stack"
import { Center } from "@astryxdesign/core/Center"
import { Spinner } from "@astryxdesign/core/Spinner"
import { Icon } from "@astryxdesign/core/Icon"
import { Badge } from "@astryxdesign/core/Badge"
import { Avatar } from "@astryxdesign/core/Avatar"
import { Button } from "@astryxdesign/core/Button"
import { Link } from "@astryxdesign/core/Link"
import { Text } from "@astryxdesign/core/Text"
import { DropdownMenu, type DropdownMenuOption } from "@astryxdesign/core/DropdownMenu"
import { ThemeToggle } from "@/components/theme-toggle"
import { BrandMark } from "@/components/brand"
import { alertsAPI, authAPI } from "@/lib/api"
import { clearSession, homeFor, updateSessionUser, useSession, type UserRole } from "@/lib/auth"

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
  const [collapsed, setCollapsed] = useState(false)
  const [alertCount, setAlertCount] = useState<number | null>(null)

  const allowed = !!session && (role === "OFFICER" || session.user.role === "ADMIN")

  // Guard: redirect to login (or the user's own area) when not allowed here
  useEffect(() => {
    if (session === undefined) return
    if (!session) router.replace(`/login?next=${encodeURIComponent(pathname)}`)
    else if (!allowed) router.replace(homeFor(session.user.role))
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
      // storage unavailable
    }
  }, [])

  const onCollapsedChange = (next: boolean) => {
    setCollapsed(next)
    try {
      localStorage.setItem(COLLAPSE_KEY, next ? "1" : "0")
    } catch {
      // storage unavailable
    }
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

  const root = nav[0]?.href
  const isActive = (href: string) => (href === root ? pathname === href : pathname.startsWith(href))

  const signOut = () => {
    clearSession()
    router.replace("/login")
  }

  if (!allowed) {
    return (
      <Center height="100dvh">
        <Spinner size="lg" label="Checking your session" />
      </Center>
    )
  }

  const user = session.user
  const roleLabel = user.rank || (user.role === "ADMIN" ? "Administrator" : "Officer")

  const accountItems: DropdownMenuOption[] = [
    {
      type: "section",
      title: user.email,
      items: [
        ...(user.role === "ADMIN"
          ? [
              {
                id: "switch",
                label: role === "ADMIN" ? "Open patrol view" : "Open command center",
                icon: Repeat,
                href: role === "ADMIN" ? "/patrol" : "/admin",
              },
              { id: "settings", label: "Settings", icon: Settings, href: "/admin/settings" },
            ]
          : []),
      ],
    },
    { type: "divider" },
    { id: "signout", label: "Sign out", icon: LogOut, variant: "destructive", onClick: signOut },
  ]

  const alertsButton = (
    <Button
      label={alertCount ? `Alerts, ${alertCount} unacknowledged` : "Alerts"}
      variant="ghost"
      isIconOnly
      tooltip="Alerts"
      href={alertsHref}
      icon={<Icon icon={Bell} size="sm" />}
      endContent={alertCount ? <Badge variant="error" label={alertCount > 99 ? "99+" : alertCount} /> : undefined}
    />
  )

  return (
    <AxAppShell
      variant="elevated"
      contentPadding={0}
      topNav={
        <TopNav
          label="Account and alerts"
          heading={
            <TopNavHeading
              heading="JanRakshAI"
              headingHref={root}
              subheading={subtitle}
              logo={<BrandMark size={32} />}
              logoLabel="JanRakshAI home"
            />
          }
          endContent={
            <HStack gap={1} vAlign="center">
              <ThemeToggle />
              {alertsButton}
              <DropdownMenu
                hasChevron={false}
                alignment="end"
                menuWidth={260}
                header={
                  <VStack gap={0.5} padding={3}>
                    <Text type="label" maxLines={1}>{user.name || user.email}</Text>
                    <Text type="supporting" maxLines={1}>{roleLabel}</Text>
                  </VStack>
                }
                renderTrigger={(trigger) => (
                  <Button
                    {...trigger}
                    label={`Account menu for ${user.name || user.email}`}
                    variant="ghost"
                    isIconOnly
                    icon={<Avatar name={user.name || user.email} size="sm" />}
                  />
                )}
                items={accountItems}
              />
            </HStack>
          }
        />
      }
      sideNav={
        <SideNav
          aria-label={`${title} navigation`}
          collapsible={{ isCollapsed: collapsed, onCollapsedChange, hasButton: true, buttonLabel: "Collapse navigation" }}
        >
          <SideNavSection title={title}>
            {nav.map((item) => (
              <SideNavItem
                key={item.href}
                label={item.label}
                icon={item.icon}
                href={item.href}
                isSelected={isActive(item.href)}
              />
            ))}
          </SideNavSection>
        </SideNav>
      }
    >
      <VStack gap={0} paddingBlockEnd={bottomNav ? 10 : 0} minHeight="100%">
        {children}
      </VStack>
      {bottomNav && <BottomTabs nav={nav} isActive={isActive} />}
    </AxAppShell>
  )
}

/** Thumb-reachable tab bar for field officers on phones (hidden from large screens). */
function BottomTabs({ nav, isActive }: { nav: NavItem[]; isActive: (href: string) => boolean }) {
  return (
    <HStack
      as="nav"
      aria-label="Quick navigation"
      gap={0}
      hAlign="between"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      {nav.map((item) => {
        const active = isActive(item.href)
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className="flex-1 py-2"
            color={active ? "accent" : "secondary"}
            isStandalone
          >
            <VStack gap={0.5} hAlign="center">
              <Icon icon={item.icon} size="md" color={active ? "accent" : "secondary"} />
              <Text type="supporting" size="2xs" color={active ? "accent" : "secondary"} weight={active ? "semibold" : "normal"}>
                {item.label}
              </Text>
            </VStack>
          </Link>
        )
      })}
    </HStack>
  )
}
