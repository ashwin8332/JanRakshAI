"use client"

import React, { useMemo, useState } from "react"
import { Bell, RefreshCw } from "lucide-react"
import { HStack } from "@astryxdesign/core/Stack"
import { Card } from "@astryxdesign/core/Card"
import { Text } from "@astryxdesign/core/Text"
import { Button } from "@astryxdesign/core/Button"
import { Icon } from "@astryxdesign/core/Icon"
import { List, ListItem } from "@astryxdesign/core/List"
import { Token } from "@astryxdesign/core/Token"
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl"
import { EmptyState, ErrorState, ListSkeleton, Page } from "@/components/page-states"
import { alertsAPI, errorMessage } from "@/lib/api"
import { timeAgo, titleCase } from "@/lib/format"
import { toast } from "@/lib/notify"
import { useApi } from "@/lib/use-api"
import type { Alert } from "@/app/api/index"

type Filter = "open" | "emergency" | "all"
const PRIORITY_COLOR: Record<string, "red" | "orange" | "yellow" | "gray"> = { CRITICAL: "red", HIGH: "orange", MEDIUM: "yellow", LOW: "gray" }

export default function PatrolAlerts() {
  const [filter, setFilter] = useState<Filter>("open")
  const [busy, setBusy] = useState<string | null>(null)
  const { data, error, loading, reload, setData } = useApi<Alert[]>(() => alertsAPI.getAll({ limit: 100 }), [], { pollMs: 30_000 })

  const alerts = useMemo(() => {
    const all = data ?? []
    if (filter === "open") return all.filter((a) => !a.acknowledged)
    if (filter === "emergency") return all.filter((a) => a.type === "EMERGENCY")
    return all
  }, [data, filter])
  const openCount = (data ?? []).filter((a) => !a.acknowledged).length

  const acknowledge = async (alert: Alert) => {
    setBusy(alert.id)
    try {
      const updated = await alertsAPI.acknowledge(alert.id)
      setData((list) => (list ?? []).map((a) => (a.id === alert.id ? updated : a)))
      toast.success("Alert acknowledged")
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setBusy(null)
    }
  }

  return (
    <Page
      title="Alerts"
      description={`${openCount} open. Refreshes every 30 seconds.`}
      width="narrow"
      actions={<Button label="Refresh" variant="secondary" size="sm" icon={<Icon icon={RefreshCw} size="sm" />} isLoading={loading && !!data} onClick={reload} />}
    >
      <SegmentedControl label="Show" value={filter} onChange={(v) => setFilter(v as Filter)} layout="fill">
        <SegmentedControlItem value="open" label="Open" />
        <SegmentedControlItem value="emergency" label="Emergency" />
        <SegmentedControlItem value="all" label="All" />
      </SegmentedControl>
      {error && !data ? (
        <ErrorState message={error} onRetry={reload} />
      ) : !data ? (
        <ListSkeleton rows={5} />
      ) : alerts.length === 0 ? (
        <EmptyState icon={Bell} title={filter === "open" ? "No open alerts" : "No alerts"} description="New alerts from the command center appear here." />
      ) : (
        <Card>
          <List hasDividers edge="flush">
            {alerts.map((a) => (
              <ListItem
                key={a.id}
                align="first-line"
                label={<Text type="body">{a.message}</Text>}
                description={`${titleCase(a.type)}${a.zone?.name ? ` · ${a.zone.name}` : ""} · ${timeAgo(a.createdAt)}${a.acknowledged ? " · acknowledged" : ""}`}
                endContent={
                  <HStack gap={2} vAlign="center">
                    <Token label={titleCase(a.priority)} color={PRIORITY_COLOR[a.priority] ?? "gray"} size="sm" />
                    {!a.acknowledged && <Button label="Acknowledge" variant="secondary" size="sm" isLoading={busy === a.id} onClick={() => acknowledge(a)} />}
                  </HStack>
                }
              />
            ))}
          </List>
        </Card>
      )}
    </Page>
  )
}
