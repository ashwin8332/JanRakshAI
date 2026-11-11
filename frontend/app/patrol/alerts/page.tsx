"use client"

import React, { useMemo, useState } from "react"
import { toast } from "sonner"
import { AlertTriangle, Bell, CheckCircle2, Loader2, RefreshCw, Siren } from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { EmptyState, ErrorState, ListSkeleton, PageHeader } from "@/components/page-states"
import { alertsAPI, errorMessage } from "@/lib/api"
import { formatDateTime, timeAgo, titleCase } from "@/lib/format"
import { useApi } from "@/lib/use-api"
import type { Alert } from "@/app/api/index"

type Filter = "open" | "emergency" | "all"

const priorityStyle: Record<string, string> = {
  HIGH: "border-destructive/50 text-destructive",
  MEDIUM: "border-amber-500/50 text-amber-600 dark:text-amber-400",
  LOW: "border-border text-muted-foreground",
}

export default function PatrolAlerts() {
  const [filter, setFilter] = useState<Filter>("open")
  const [busy, setBusy] = useState<string | null>(null)
  const { data, error, loading, reload, setData } = useApi<Alert[]>(
    () => alertsAPI.getAll({ limit: 100 }),
    [],
    { pollMs: 30_000 },
  )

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
    <div className="mx-auto max-w-3xl space-y-4 p-4 lg:p-6">
      <PageHeader
        title="Alerts"
        description={`${openCount} open alert${openCount === 1 ? "" : "s"} · refreshes every 30 seconds`}
        actions={
          <Button variant="outline" size="sm" onClick={reload} disabled={loading}>
            <RefreshCw className={`mr-2 h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Refresh
          </Button>
        }
      />

      <Tabs value={filter} onValueChange={(v) => setFilter(v as Filter)}>
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="open">Open</TabsTrigger>
          <TabsTrigger value="emergency">Emergency</TabsTrigger>
          <TabsTrigger value="all">All</TabsTrigger>
        </TabsList>
      </Tabs>

      {error && !data ? (
        <ErrorState message={error} onRetry={reload} />
      ) : !data ? (
        <ListSkeleton rows={5} />
      ) : alerts.length === 0 ? (
        <EmptyState
          icon={filter === "open" ? CheckCircle2 : Bell}
          title={filter === "open" ? "All clear" : "No alerts"}
          description={filter === "open" ? "There are no unacknowledged alerts." : "Nothing to show for this filter."}
        />
      ) : (
        <ul className="space-y-3">
          {alerts.map((alert) => (
            <li key={alert.id}>
              <Card className={alert.type === "EMERGENCY" && !alert.acknowledged ? "border-destructive/50 bg-destructive/5" : ""}>
                <CardContent className="flex items-start gap-3 p-4">
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
                      alert.type === "EMERGENCY" ? "bg-destructive/15 text-destructive" : "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                    }`}
                  >
                    {alert.type === "EMERGENCY" ? <Siren className="h-5 w-5" /> : <AlertTriangle className="h-5 w-5" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="outline" className="text-[10px]">{titleCase(alert.type)}</Badge>
                      <Badge variant="outline" className={`text-[10px] ${priorityStyle[alert.priority] ?? ""}`}>
                        {titleCase(alert.priority)}
                      </Badge>
                    </div>
                    <p className="mt-1.5 text-sm text-foreground">{alert.message}</p>
                    <p className="mt-1 text-xs text-muted-foreground" title={formatDateTime(alert.createdAt)}>
                      {timeAgo(alert.createdAt)}
                      {alert.acknowledged && ` · acknowledged ${timeAgo(alert.acknowledgedAt)}`}
                    </p>
                  </div>
                  {!alert.acknowledged && (
                    <Button size="sm" variant="outline" onClick={() => acknowledge(alert)} disabled={busy === alert.id}>
                      {busy === alert.id ? <Loader2 className="h-4 w-4 animate-spin" /> : "Acknowledge"}
                    </Button>
                  )}
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
