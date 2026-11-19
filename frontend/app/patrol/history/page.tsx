"use client"

import React, { useMemo } from "react"
import { CheckCircle2, History, MapPin, RefreshCw, Route, TriangleAlert } from "lucide-react"
import { VStack, HStack } from "@astryxdesign/core/Stack"
import { Grid } from "@astryxdesign/core/Grid"
import { Card } from "@astryxdesign/core/Card"
import { Text } from "@astryxdesign/core/Text"
import { Button } from "@astryxdesign/core/Button"
import { Icon } from "@astryxdesign/core/Icon"
import { List, ListItem } from "@astryxdesign/core/List"
import { CardsSkeleton, EmptyState, ErrorState, ListSkeleton, Page, StatCard, StatusToken } from "@/components/page-states"
import { patrolsAPI } from "@/lib/api"
import { formatDate, formatTime } from "@/lib/format"
import { useApi } from "@/lib/use-api"
import type { Patrol } from "@/app/api/index"

function duration(p: Patrol) {
  if (!p.startTime || !p.endTime) return null
  const mins = Math.max(0, Math.round((new Date(p.endTime).getTime() - new Date(p.startTime).getTime()) / 60000))
  return mins >= 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : `${mins}m`
}

export default function PatrolHistory() {
  const { data, error, loading, reload } = useApi<Patrol[]>(() => patrolsAPI.getMine(), [])
  const stats = useMemo(() => {
    const list = data ?? []
    return {
      total: list.length,
      completed: list.filter((p) => p.status === "COMPLETED").length,
      checkpoints: list.reduce((s, p) => s + (p.completedCheckpoints || 0), 0),
      incidents: list.reduce((s, p) => s + (p.incidentsReported || 0), 0),
    }
  }, [data])

  return (
    <Page
      title="Patrol history"
      description="Patrols assigned to you, newest first."
      width="narrow"
      actions={<Button label="Refresh" variant="secondary" size="sm" icon={<Icon icon={RefreshCw} size="sm" />} isLoading={loading && !!data} onClick={reload} />}
    >
      {!data && !error ? (
        <CardsSkeleton count={4} />
      ) : (
        <Grid columns={{ minWidth: 140, repeat: "fit" }} gap={3}>
          <StatCard label="Patrols" value={stats.total} icon={Route} tone="blue" />
          <StatCard label="Completed" value={stats.completed} icon={CheckCircle2} tone="green" />
          <StatCard label="Stops visited" value={stats.checkpoints} icon={MapPin} />
          <StatCard label="Incidents" value={stats.incidents} icon={TriangleAlert} tone={stats.incidents ? "orange" : "default"} />
        </Grid>
      )}
      {error && !data ? (
        <ErrorState message={error} onRetry={reload} />
      ) : !data ? (
        <ListSkeleton rows={4} />
      ) : data.length === 0 ? (
        <EmptyState icon={History} title="No patrols yet" description="Patrols assigned to you are listed here." />
      ) : (
        <Card>
          <List hasDividers edge="flush">
            {data.map((p) => (
              <ListItem
                key={p.id}
                align="first-line"
                label={
                  <HStack gap={2} vAlign="center" wrap="wrap">
                    <Text type="label">{p.patrolNumber}</Text>
                    <Text type="supporting">{p.zone?.name ?? "No zone"}</Text>
                  </HStack>
                }
                description={
                  <VStack gap={0}>
                    <Text type="supporting">
                      {formatDate(p.startTime)} {formatTime(p.startTime)}{p.endTime ? ` to ${formatTime(p.endTime)}` : ""}{duration(p) ? ` · ${duration(p)}` : ""}
                    </Text>
                    <Text type="supporting">
                      Stops {p.completedCheckpoints} of {p.totalCheckpoints}{p.incidentsReported > 0 ? ` · ${p.incidentsReported} incident(s)` : ""}
                    </Text>
                  </VStack>
                }
                endContent={<StatusToken status={p.status} />}
              />
            ))}
          </List>
        </Card>
      )}
    </Page>
  )
}
