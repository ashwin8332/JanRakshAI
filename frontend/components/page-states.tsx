"use client"

import React from "react"
import { AlertTriangle, Inbox, TrendingDown, TrendingUp, type LucideIcon } from "lucide-react"
import { VStack, HStack } from "@astryxdesign/core/Stack"
import { Heading, Text } from "@astryxdesign/core/Text"
import { Card } from "@astryxdesign/core/Card"
import { Button } from "@astryxdesign/core/Button"
import { Banner } from "@astryxdesign/core/Banner"
import { Skeleton } from "@astryxdesign/core/Skeleton"
import { Grid } from "@astryxdesign/core/Grid"
import { Icon } from "@astryxdesign/core/Icon"
import { Token } from "@astryxdesign/core/Token"
import { List, ListItem } from "@astryxdesign/core/List"
import { EmptyState as AxEmptyState } from "@astryxdesign/core/EmptyState"

/** Page wrapper: consistent gutters, max width and heading for every app screen. */
export function Page({
  title,
  description,
  actions,
  children,
  width = "wide",
}: {
  title: string
  description?: React.ReactNode
  actions?: React.ReactNode
  children: React.ReactNode
  width?: "wide" | "narrow"
}) {
  return (
    <VStack gap={6} className={`mx-auto w-full p-4 lg:p-6 ${width === "narrow" ? "max-w-4xl" : "max-w-7xl"}`}>
      <PageHeader title={title} description={description} actions={actions} />
      {children}
    </VStack>
  )
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string
  description?: React.ReactNode
  actions?: React.ReactNode
  className?: string
}) {
  return (
    <HStack gap={4} hAlign="between" vAlign="end" wrap="wrap">
      <VStack gap={1}>
        <Heading level={1}>{title}</Heading>
        {description && <Text type="body" color="secondary">{description}</Text>}
      </VStack>
      {actions && <HStack gap={2} wrap="wrap" vAlign="center">{actions}</HStack>}
    </HStack>
  )
}

/** A titled block inside a page. */
export function PageSection({
  title,
  description,
  actions,
  children,
}: {
  title: string
  description?: React.ReactNode
  actions?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <VStack gap={3}>
      <HStack gap={3} hAlign="between" vAlign="center" wrap="wrap">
        <VStack gap={0.5}>
          <Heading level={3}>{title}</Heading>
          {description && <Text type="supporting">{description}</Text>}
        </VStack>
        {actions && <HStack gap={2} vAlign="center">{actions}</HStack>}
      </HStack>
      {children}
    </VStack>
  )
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void; className?: string }) {
  return (
    <Banner
      status="error"
      title="Couldn't load this"
      description={message}
      collapsible={false}
      endContent={onRetry ? <Button label="Try again" variant="secondary" size="sm" onClick={onRetry} /> : undefined}
    />
  )
}

export function EmptyState({
  title,
  description,
  icon: IconCmp = Inbox,
  action,
}: {
  title: string
  description?: string
  icon?: LucideIcon
  action?: React.ReactNode
  className?: string
}) {
  return (
    <AxEmptyState
      title={title}
      description={description}
      icon={<Icon icon={IconCmp} size="lg" color="secondary" />}
      actions={action}
      isCompact
    />
  )
}

export function CardsSkeleton({ count = 4 }: { count?: number; className?: string }) {
  return (
    <Grid columns={{ minWidth: 200, repeat: "fit" }} gap={4}>
      {Array.from({ length: count }).map((_, i) => (
        <Skeleton key={i} height={96} />
      ))}
    </Grid>
  )
}

export function ListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <VStack gap={2}>
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} height={52} />
      ))}
    </VStack>
  )
}

type Tone = "default" | "red" | "orange" | "yellow" | "green" | "blue" | "purple" | "gray" | "teal"

/** Headline number with a short explanation underneath. */
export function StatCard({
  label,
  value,
  hint,
  icon,
  tone = "default",
}: {
  label: string
  value: React.ReactNode
  hint?: React.ReactNode
  icon?: LucideIcon
  tone?: Tone | string
}) {
  const iconColor = (
    { red: "red", orange: "orange", yellow: "yellow", green: "green", blue: "blue", purple: "purple", teal: "teal" } as const
  )[tone as "red"] ?? "secondary"
  return (
    <Card>
      <VStack gap={2}>
        <HStack gap={2} hAlign="between" vAlign="center">
          <Text type="label" color="secondary">{label}</Text>
          {icon && <Icon icon={icon} size="sm" color={iconColor} />}
        </HStack>
        <Heading level={2}>{value}</Heading>
        {hint && <Text type="supporting">{hint}</Text>}
      </VStack>
    </Card>
  )
}

const RISK_COLORS: Record<string, "red" | "orange" | "yellow" | "green" | "gray"> = {
  critical: "red",
  high: "orange",
  medium: "yellow",
  low: "green",
}

/** Risk or crowd level as a coloured token (Critical / High / Medium / Low). */
export function LevelToken({ level, size = "sm", suffix }: { level: string; size?: "sm" | "md" | "lg"; suffix?: string }) {
  const key = (level || "").toLowerCase()
  const label = key ? key.charAt(0).toUpperCase() + key.slice(1) : "Unknown"
  return <Token label={suffix ? `${label} ${suffix}` : label} color={RISK_COLORS[key] ?? "gray"} size={size} />
}

const STATUS_COLORS: Record<string, "red" | "orange" | "yellow" | "green" | "blue" | "gray" | "purple"> = {
  open: "orange",
  filed: "blue",
  draft: "gray",
  investigating: "purple",
  under_investigation: "purple",
  in_progress: "purple",
  escalated: "red",
  resolved: "green",
  closed: "green",
  transferred: "gray",
  active: "green",
  paused: "yellow",
  completed: "gray",
  cancelled: "gray",
  suspended: "red",
  invited: "yellow",
  pending: "yellow",
  approved: "green",
  rejected: "red",
  urgent: "red",
  critical: "red",
  high: "orange",
  medium: "yellow",
  low: "green",
}

/** Workflow status (FIR, complaint, patrol, officer) as a coloured token. */
export function StatusToken({ status, size = "sm" }: { status: string | null | undefined; size?: "sm" | "md" | "lg" }) {
  const key = (status || "").toLowerCase()
  const label = key ? key.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase()) : "Unknown"
  return <Token label={label} color={STATUS_COLORS[key] ?? "gray"} size={size} />
}

export interface Driver {
  key?: string
  label: string
  detail: string
  effect: "up" | "down"
  weight?: number
  value?: number
}

/** "Why" list for an AI estimate: each factor, which way it pushes, and the evidence. */
export function DriverList({ drivers, max = 5, dense = false }: { drivers: Driver[] | undefined; max?: number; dense?: boolean }) {
  if (!drivers?.length) return null
  return (
    <List density={dense ? "compact" : "balanced"} edge="flush" hasDividers>
      {drivers.slice(0, max).map((d, i) => (
        <ListItem
          key={`${d.key ?? d.label}-${i}`}
          align="first-line"
          startContent={
            <Icon
              icon={d.effect === "up" ? TrendingUp : TrendingDown}
              size="sm"
              color={d.effect === "up" ? "error" : "success"}
              aria-label={d.effect === "up" ? "Raises the estimate" : "Lowers the estimate"}
            />
          }
          label={<Text type="label">{d.label}</Text>}
          description={<Text type="supporting">{d.detail}</Text>}
        />
      ))}
    </List>
  )
}

/** Small "how sure are we" note for AI output. */
export function BasisNote({ children }: { children: React.ReactNode }) {
  return (
    <HStack gap={1.5} vAlign="start">
      <Icon icon={AlertTriangle} size="xsm" color="secondary" />
      <Text type="supporting">{children}</Text>
    </HStack>
  )
}
