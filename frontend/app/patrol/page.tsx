"use client"

import React, { useMemo, useState } from "react"
import Link from "next/link"
import { toast } from "sonner"
import {
  AlertTriangle, Bell, CheckCircle2, Clock, Flag, Loader2, LocateFixed, MapPin, Navigation, Shield, Siren,
} from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { EmptyState, ErrorState, ListSkeleton } from "@/components/page-states"
import { levelColor } from "@/components/city-map"
import { alertsAPI, errorMessage, patrolsAPI, predictionsAPI } from "@/lib/api"
import { useSession } from "@/lib/auth"
import { formatTime, timeAgo } from "@/lib/format"
import { useApi } from "@/lib/use-api"
import type { Alert, Patrol } from "@/app/api/index"

interface TimelineHour {
  hour: number
  time: string
  risk_level: string
  combined_risk: number
  predicted_category: string
}

async function loadPatrolHome() {
  const [mine, alerts] = await Promise.all([patrolsAPI.getMine() as Promise<Patrol[]>, alertsAPI.getUnacknowledged() as Promise<Alert[]>])
  const current = mine.find((p) => p.status === "ACTIVE" || p.status === "PAUSED") ?? null
  let timeline: TimelineHour[] = []
  if (current?.zoneId) {
    try {
      timeline = (await predictionsAPI.getZoneTimeline(current.zoneId)).timeline
    } catch {
      timeline = []
    }
  }
  return { current, completed: mine.filter((p) => p.status === "COMPLETED").length, alerts, timeline }
}

export default function PatrolDashboard() {
  const session = useSession()
  const { data, error, loading, reload, setData } = useApi(loadPatrolHome, [], { pollMs: 60_000 })
  const [busy, setBusy] = useState<string | null>(null)
  const [sosOpen, setSosOpen] = useState(false)

  const patrol = data?.current ?? null
  const done = patrol?.completedCheckpoints ?? 0
  const total = patrol?.totalCheckpoints ?? 0
  const progress = total ? Math.round((done / total) * 100) : 0

  const outlook = useMemo(() => {
    const hour = new Date().getHours()
    const tl = data?.timeline ?? []
    return Array.from({ length: 6 }, (_, i) => tl.find((t) => t.hour === (hour + i) % 24)).filter(Boolean) as TimelineHour[]
  }, [data?.timeline])

  const run = async (key: string, action: () => Promise<unknown>, success: string) => {
    setBusy(key)
    try {
      await action()
      toast.success(success)
      await reload()
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setBusy(null)
    }
  }

  const shareLocation = () => {
    if (!patrol) return
    if (!("geolocation" in navigator)) {
      toast.error("Location is not available on this device.")
      return
    }
    setBusy("location")
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          await patrolsAPI.updateLocation(patrol.id, pos.coords.latitude, pos.coords.longitude)
          toast.success("Location shared with the command center")
        } catch (err) {
          toast.error(errorMessage(err))
        } finally {
          setBusy(null)
        }
      },
      () => {
        toast.error("Could not get your location. Allow location access and try again.")
        setBusy(null)
      },
      { enableHighAccuracy: true, timeout: 10_000 },
    )
  }

  const sendSOS = () =>
    run(
      "sos",
      () =>
        alertsAPI.createEmergency(
          `SOS from ${session?.user.name || session?.user.email || "patrol unit"}${patrol ? ` (${patrol.patrolNumber})` : ""}`,
          patrol?.id,
          patrol?.zoneId,
        ),
      "Emergency alert sent to the command center",
    )

  const acknowledge = (alert: Alert) =>
    run(`ack-${alert.id}`, async () => {
      await alertsAPI.acknowledge(alert.id)
      setData((d) => (d ? { ...d, alerts: d.alerts.filter((a) => a.id !== alert.id) } : d))
    }, "Alert acknowledged")

  if (error && !data) {
    return (
      <div className="p-4">
        <ErrorState message={error} onRetry={reload} />
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4 p-4 lg:p-6">
      {/* Duty banner */}
      <Card className={patrol ? "border-emerald-500/40 bg-emerald-500/5" : "border-border"}>
        <CardContent className="flex items-center justify-between gap-3 p-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${patrol ? "bg-emerald-500/15" : "bg-muted"}`}>
              <Shield className={`h-5 w-5 ${patrol ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground"}`} />
            </div>
            <div className="min-w-0">
              <p className="truncate font-semibold text-foreground">
                {loading && !data ? "Loading…" : patrol ? "On duty" : "No active patrol"}
              </p>
              <p className="truncate text-xs text-muted-foreground">
                {patrol
                  ? `Started ${timeAgo(patrol.startTime)}`
                  : `Hello ${session?.user.name?.split(" ")[0] ?? "officer"} – you'll see your assignment here`}
              </p>
            </div>
          </div>
          {patrol && (
            <div className="shrink-0 text-right">
              <p className="font-mono text-sm font-semibold text-foreground">{patrol.patrolNumber}</p>
              <p className="text-xs text-muted-foreground">{Math.max(patrol.officers.length, 1)} officer(s)</p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Assignment */}
      {!data ? (
        <ListSkeleton rows={2} />
      ) : patrol ? (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <MapPin className="h-4 w-4 text-primary" /> Assigned zone
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-lg font-semibold text-foreground">{patrol.zone?.name ?? "Unassigned zone"}</p>
                {patrol.scheduledStart && (
                  <p className="flex items-center gap-1 text-xs text-muted-foreground">
                    <Clock className="h-3 w-3" /> {formatTime(patrol.scheduledStart)} – {formatTime(patrol.scheduledEnd)}
                  </p>
                )}
              </div>
              {outlook[0] && (
                <Badge variant="outline" style={{ color: levelColor(outlook[0].risk_level), borderColor: levelColor(outlook[0].risk_level) }}>
                  {outlook[0].risk_level} risk now
                </Badge>
              )}
            </div>

            <div>
              <div className="mb-2 flex justify-between text-sm">
                <span className="text-muted-foreground">Checkpoints</span>
                <span className="font-medium tabular-nums text-foreground">{done}/{total || "—"}</span>
              </div>
              <Progress value={progress} className="h-2" aria-label="Checkpoint progress" />
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Button asChild className="col-span-2 sm:col-span-1">
                <Link href="/patrol/routes"><Navigation className="mr-2 h-4 w-4" /> Route</Link>
              </Button>
              <Button
                variant="outline"
                disabled={!!busy || (total > 0 && done >= total)}
                onClick={() => run("checkpoint", () => patrolsAPI.completeCheckpoint(patrol.id), "Checkpoint recorded")}
              >
                {busy === "checkpoint" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-2 h-4 w-4" />}
                Check in
              </Button>
              <Button variant="outline" disabled={!!busy} onClick={shareLocation}>
                {busy === "location" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <LocateFixed className="mr-2 h-4 w-4" />}
                Location
              </Button>
              <Button
                variant="outline"
                disabled={!!busy}
                onClick={() => run("end", () => patrolsAPI.end(patrol.id), "Patrol completed")}
              >
                {busy === "end" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Flag className="mr-2 h-4 w-4" />}
                End
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <EmptyState
          icon={Navigation}
          title="No patrol assigned to you right now"
          description="Your command center assigns patrols. Completed patrols appear in History."
          action={<Button variant="outline" asChild><Link href="/patrol/history">View history</Link></Button>}
        />
      )}

      {/* SOS */}
      <Button
        variant="destructive"
        size="lg"
        className="h-14 w-full text-base font-semibold"
        onClick={() => setSosOpen(true)}
        disabled={busy === "sos"}
      >
        {busy === "sos" ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : <Siren className="mr-2 h-5 w-5" />}
        Emergency SOS
      </Button>
      <AlertDialog open={sosOpen} onOpenChange={setSosOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Send emergency alert?</AlertDialogTitle>
            <AlertDialogDescription>
              The command center is notified immediately with your patrol and zone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-white hover:bg-destructive/90" onClick={sendSOS}>
              Send SOS
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Risk outlook */}
      {patrol && outlook.length > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <AlertTriangle className="h-4 w-4 text-amber-500" /> AI risk outlook (next 6 hours)
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
              {outlook.map((t) => (
                <div key={t.hour} className="rounded-lg border border-border p-2 text-center">
                  <p className="text-xs text-muted-foreground">{t.time}</p>
                  <p className="mt-1 text-sm font-semibold" style={{ color: levelColor(t.risk_level) }}>{t.risk_level}</p>
                  <p className="text-[10px] text-muted-foreground tabular-nums">{Math.round(t.combined_risk * 100)}%</p>
                </div>
              ))}
            </div>
            <p className="mt-3 text-xs text-muted-foreground">Most likely: {outlook[0]?.predicted_category}</p>
          </CardContent>
        </Card>
      )}

      {/* Alerts */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Bell className="h-4 w-4 text-primary" /> Open alerts
          </CardTitle>
          <Button variant="ghost" size="sm" className="text-primary" asChild>
            <Link href="/patrol/alerts">View all</Link>
          </Button>
        </CardHeader>
        <CardContent className="space-y-2">
          {!data ? (
            <ListSkeleton rows={2} />
          ) : data.alerts.length === 0 ? (
            <p className="py-4 text-center text-sm text-muted-foreground">No open alerts. All clear.</p>
          ) : (
            data.alerts.slice(0, 3).map((a) => (
              <div key={a.id} className="flex items-start justify-between gap-3 rounded-lg border border-border p-3">
                <div className="min-w-0">
                  <p className="text-sm text-foreground">{a.message}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">{a.type} · {timeAgo(a.createdAt)}</p>
                </div>
                <Button size="sm" variant="outline" disabled={!!busy} onClick={() => acknowledge(a)}>
                  {busy === `ack-${a.id}` ? <Loader2 className="h-4 w-4 animate-spin" /> : "Ack"}
                </Button>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  )
}
