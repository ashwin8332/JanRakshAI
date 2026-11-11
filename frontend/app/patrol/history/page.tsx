"use client"

import React, { useMemo } from "react"
import { CheckCircle2, Clock, History, MapPin, RefreshCw, Route, XCircle } from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { EmptyState, ErrorState, ListSkeleton, PageHeader, StatCard } from "@/components/page-states"
import { patrolsAPI } from "@/lib/api"
import { formatDate, formatTime, titleCase } from "@/lib/format"
import { useApi } from "@/lib/use-api"
import type { Patrol } from "@/app/api/index"

function duration(p: Patrol) {
  if (!p.startTime || !p.endTime) return null
  const mins = Math.max(0, Math.round((new Date(p.endTime).getTime() - new Date(p.startTime).getTime()) / 60000))
  return mins >= 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : `${mins}m`
}

const statusStyle: Record<string, string> = {
  COMPLETED: "text-emerald-600 dark:text-emerald-400 border-emerald-500/40",
  CANCELLED: "text-muted-foreground border-border",
  ACTIVE: "text-primary border-primary/40",
  PAUSED: "text-amber-600 dark:text-amber-400 border-amber-500/40",
}

export default function PatrolHistory() {
  const { data, error, loading, reload } = useApi<Patrol[]>(() => patrolsAPI.getMine(), [])

  const stats = useMemo(() => {
    const list = data ?? []
    const completed = list.filter((p) => p.status === "COMPLETED")
    return {
      total: list.length,
      completed: completed.length,
      checkpoints: list.reduce((s, p) => s + (p.completedCheckpoints || 0), 0),
      incidents: list.reduce((s, p) => s + (p.incidentsReported || 0), 0),
    }
  }, [data])

  return (
    <div className="mx-auto max-w-3xl space-y-4 p-4 lg:p-6">
      <PageHeader
        title="Patrol history"
        description="Your assigned and completed patrols"
        actions={
          <Button variant="outline" size="sm" onClick={reload} disabled={loading}>
            <RefreshCw className={`mr-2 h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Refresh
          </Button>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard label="Patrols" value={stats.total} icon={<Route className="h-5 w-5" />} tone="primary" loading={!data} />
        <StatCard label="Completed" value={stats.completed} icon={<CheckCircle2 className="h-5 w-5" />} tone="success" loading={!data} />
        <StatCard label="Checkpoints" value={stats.checkpoints} icon={<MapPin className="h-5 w-5" />} loading={!data} />
        <StatCard label="Incidents" value={stats.incidents} icon={<XCircle className="h-5 w-5" />} tone="warning" loading={!data} />
      </div>

      {error && !data ? (
        <ErrorState message={error} onRetry={reload} />
      ) : !data ? (
        <ListSkeleton rows={4} />
      ) : data.length === 0 ? (
        <EmptyState icon={History} title="No patrols yet" description="Patrols assigned to you will be listed here." />
      ) : (
        <ul className="space-y-3">
          {data.map((p) => (
            <li key={p.id}>
              <Card>
                <CardContent className="space-y-2 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-mono text-sm font-semibold text-foreground">{p.patrolNumber}</p>
                    <Badge variant="outline" className={statusStyle[p.status] ?? ""}>{titleCase(p.status)}</Badge>
                  </div>
                  <p className="flex items-center gap-1.5 text-sm text-foreground">
                    <MapPin className="h-3.5 w-3.5 text-muted-foreground" /> {p.zone?.name ?? "No zone"}
                  </p>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1">
                      <Clock className="h-3 w-3" /> {formatDate(p.startTime)} · {formatTime(p.startTime)}
                      {p.endTime && ` – ${formatTime(p.endTime)}`}
                    </span>
                    {duration(p) && <span>Duration {duration(p)}</span>}
                    <span>Checkpoints {p.completedCheckpoints}/{p.totalCheckpoints}</span>
                    {p.incidentsReported > 0 && <span>{p.incidentsReported} incident(s)</span>}
                  </div>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
