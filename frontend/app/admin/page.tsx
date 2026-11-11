"use client"

import React, { useMemo } from "react"
import Link from "next/link"
import {
  Activity, AlertTriangle, Bell, Car, Clock, FileText, MapPin, RefreshCw, ShieldAlert, ShieldCheck, TrendingUp, Users,
} from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import CityMap, { type HeatPoint, type MapPolygon, riskColor, zonePoints } from "@/components/city-map"
import { EmptyState, ErrorState, ListSkeleton, PageHeader, StatCard } from "@/components/page-states"
import { alertsAPI, firsAPI, hotspotsAPI, patrolsAPI, zonesAPI } from "@/lib/api"
import { percent, timeAgo, titleCase } from "@/lib/format"
import { useApi } from "@/lib/use-api"
import type { Alert, Patrol, Zone } from "@/app/api/index"

interface DashboardData {
  zones: Zone[]
  activePatrols: Patrol[]
  firStats: { total: number; lastSevenDays: number; last24Hours: number; underInvestigation: number }
  alerts: Alert[]
  crimes: { latitude: number; longitude: number; severity: number }[]
}

async function loadDashboard(): Promise<DashboardData> {
  const [zones, activePatrols, firStats, alerts, crimes] = await Promise.all([
    zonesAPI.getAll(),
    patrolsAPI.getActive(),
    firsAPI.getStats(),
    alertsAPI.getAll({ limit: 6 }),
    hotspotsAPI.getCrimes(1500).catch(() => []),
  ])
  return { zones, activePatrols, firStats, alerts, crimes }
}

const priorityDot: Record<string, string> = {
  HIGH: "bg-destructive",
  MEDIUM: "bg-amber-500",
  LOW: "bg-muted-foreground",
}

export default function AdminDashboard() {
  const { data, error, loading, updatedAt, reload } = useApi(loadDashboard, [], { pollMs: 60_000 })

  const zoneRisk = (z: Zone) => z.riskScore ?? z.riskBase ?? 0
  const counts = useMemo(() => {
    const zones = data?.zones ?? []
    return {
      high: zones.filter((z) => zoneRisk(z) >= 0.6).length,
      medium: zones.filter((z) => zoneRisk(z) >= 0.3 && zoneRisk(z) < 0.6).length,
      low: zones.filter((z) => zoneRisk(z) < 0.3).length,
    }
  }, [data?.zones])

  const topZones = useMemo(
    () => [...(data?.zones ?? [])].sort((a, b) => zoneRisk(b) - zoneRisk(a)).slice(0, 5),
    [data?.zones],
  )

  const heat: HeatPoint[] = useMemo(
    () => (data?.crimes ?? []).map((c) => [c.latitude, c.longitude, Math.min(1, (c.severity || 1) / 4)]),
    [data?.crimes],
  )

  const polygons: MapPolygon[] = useMemo(
    () =>
      (data?.zones ?? []).map((z) => ({
        id: z.id,
        points: zonePoints(z.coords),
        color: riskColor(zoneRisk(z)),
        fillOpacity: 0.08,
        tooltip: `${z.name} · risk ${percent(zoneRisk(z))}`,
      })),
    [data?.zones],
  )

  return (
    <div className="space-y-6 p-4 lg:p-6">
      <PageHeader
        title="Command Center"
        description="Live city overview: zone risk, patrols, FIRs and alerts"
        actions={
          <>
            <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Clock className="h-3.5 w-3.5" />
              {updatedAt ? `Updated ${timeAgo(updatedAt)}` : "Loading…"}
            </span>
            <Button variant="outline" size="sm" onClick={reload} disabled={loading}>
              <RefreshCw className={`mr-2 h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Refresh
            </Button>
          </>
        }
      />

      {error && !data ? (
        <ErrorState message={error} onRetry={reload} />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-6">
            <StatCard label="High risk" value={counts.high} icon={<AlertTriangle className="h-5 w-5" />} tone="danger" loading={!data} />
            <StatCard label="Medium risk" value={counts.medium} icon={<ShieldAlert className="h-5 w-5" />} tone="warning" loading={!data} />
            <StatCard label="Low risk" value={counts.low} icon={<ShieldCheck className="h-5 w-5" />} tone="success" loading={!data} />
            <StatCard label="Active patrols" value={data?.activePatrols.length ?? 0} icon={<Car className="h-5 w-5" />} tone="primary" loading={!data} />
            <StatCard label="FIRs (24 h)" value={data?.firStats.last24Hours ?? 0} icon={<FileText className="h-5 w-5" />} loading={!data} />
            <StatCard label="FIRs (7 days)" value={data?.firStats.lastSevenDays ?? 0} icon={<TrendingUp className="h-5 w-5" />} loading={!data} />
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader className="flex flex-row items-center justify-between space-y-0">
                <div>
                  <CardTitle className="text-lg">Crime heatmap</CardTitle>
                  <p className="text-xs text-muted-foreground">Historical incidents weighted by severity, with zone risk outlines</p>
                </div>
                <Button variant="ghost" size="sm" className="text-primary" asChild>
                  <Link href="/admin/hotspots">Full map</Link>
                </Button>
              </CardHeader>
              <CardContent>
                <CityMap className="h-[320px] sm:h-[380px]" heat={heat} polygons={polygons} fitToData ariaLabel="City crime heatmap" />
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0">
                <CardTitle className="text-lg">Recent alerts</CardTitle>
                <Button variant="ghost" size="sm" className="text-primary" asChild>
                  <Link href="/admin/complaints">View all</Link>
                </Button>
              </CardHeader>
              <CardContent className="space-y-3">
                {!data ? (
                  <ListSkeleton rows={4} />
                ) : data.alerts.length === 0 ? (
                  <EmptyState icon={Bell} title="No alerts" description="New emergency and system alerts will appear here." />
                ) : (
                  data.alerts.map((alert) => (
                    <div key={alert.id} className="flex gap-3 rounded-lg border border-border p-3">
                      <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${priorityDot[alert.priority] ?? "bg-muted-foreground"}`} />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm leading-snug text-foreground">{alert.message}</p>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                          <Badge variant="outline" className="px-1.5 py-0 text-[10px]">{titleCase(alert.type)}</Badge>
                          <span>{timeAgo(alert.createdAt)}</span>
                          {alert.acknowledged && <span className="text-emerald-600 dark:text-emerald-400">Acknowledged</span>}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0">
                <CardTitle className="text-lg">Highest-risk zones</CardTitle>
                <Button variant="ghost" size="sm" className="text-primary" asChild>
                  <Link href="/admin/hotspots">Analyze</Link>
                </Button>
              </CardHeader>
              <CardContent>
                {!data ? (
                  <ListSkeleton rows={5} />
                ) : topZones.length === 0 ? (
                  <EmptyState icon={MapPin} title="No zones yet" description="Zones are seeded automatically when the API starts." />
                ) : (
                  <ol className="space-y-4">
                    {topZones.map((zone, i) => {
                      const risk = zoneRisk(zone)
                      return (
                        <li key={zone.id} className="flex items-center gap-4">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-muted text-sm font-medium text-muted-foreground">
                            {i + 1}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <p className="truncate text-sm font-medium text-foreground">{zone.name}</p>
                              <span className="text-xs text-muted-foreground">{titleCase(zone.type)}</span>
                            </div>
                            <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-muted">
                              <div className="h-full rounded-full" style={{ width: `${Math.round(risk * 100)}%`, background: riskColor(risk) }} />
                            </div>
                          </div>
                          <span className="w-12 text-right text-sm font-semibold tabular-nums" style={{ color: riskColor(risk) }}>
                            {percent(risk)}
                          </span>
                        </li>
                      )
                    })}
                  </ol>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Quick actions</CardTitle>
              </CardHeader>
              <CardContent className="grid grid-cols-2 gap-3">
                {[
                  { href: "/admin/patrols", label: "AI patrol planning", icon: Car },
                  { href: "/admin/fir", label: "FIR management", icon: FileText },
                  { href: "/admin/hotspots", label: "Hotspot analysis", icon: MapPin },
                  { href: "/admin/crowd", label: "Crowd forecast", icon: Activity },
                  { href: "/admin/officers", label: "Officers", icon: Users },
                  { href: "/admin/complaints", label: "Complaints", icon: Bell },
                ].map((a) => (
                  <Button key={a.href} variant="outline" className="h-auto flex-col gap-2 py-4" asChild>
                    <Link href={a.href}>
                      <a.icon className="h-5 w-5 text-primary" />
                      <span className="text-xs">{a.label}</span>
                    </Link>
                  </Button>
                ))}
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  )
}
