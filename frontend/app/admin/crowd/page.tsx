"use client"

import { useState, useEffect, useCallback } from "react"
import {
  Users,
  TrendingUp,
  AlertTriangle,
  MapPin,
  RefreshCw,
  Activity,
  BarChart3,
  Clock,
  Zap,
  Eye,
} from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { crowdAPI, errorMessage } from "@/lib/api"
import { toast } from "sonner"

/* ─── Types ─────────────────────────────────────────── */
interface ZoneCrowd {
  zoneId: string
  zoneName: string
  zoneType: string
  lat: number
  lng: number
  density: number
  estimatedCount: number
  riskLevel: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL"
  confidence: number
  factors: string[]
}

interface CrowdStats {
  totalZones: number
  averageDensity: number
  maxDensity: number
  riskBreakdown: { CRITICAL: number; HIGH: number; MEDIUM: number; LOW: number }
  timestamp: string
  totalReadings: number
}

/* ─── helpers ──────────────────────────────────────── */
const RISK_STYLES: Record<string, string> = {
  CRITICAL: "bg-red-500/15 text-red-600 dark:text-red-400 border-red-500/30",
  HIGH: "bg-orange-500/15 text-orange-600 dark:text-orange-400 border-orange-500/30",
  MEDIUM: "bg-yellow-500/15 text-yellow-600 dark:text-yellow-400 border-yellow-500/30",
  LOW: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30",
}

const DENSITY_BAR_COLOR = (d: number) =>
  d >= 0.8 ? "bg-red-500" : d >= 0.6 ? "bg-orange-500" : d >= 0.4 ? "bg-yellow-500" : "bg-emerald-500"

function StatCard({ icon: Icon, label, value, sub, color = "indigo" }: {
  icon: React.ElementType; label: string; value: string | number; sub?: string; color?: string
}) {
  const colors: Record<string, string> = {
    indigo: "bg-indigo-500/10 text-indigo-400",
    orange: "bg-orange-500/10 text-orange-600 dark:text-orange-400",
    red: "bg-red-500/10 text-red-600 dark:text-red-400",
    emerald: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
  }
  return (
    <Card className="bg-card border-border">
      <CardContent className="p-5">
        <div className="flex items-start justify-between mb-3">
          <p className="text-sm text-muted-foreground">{label}</p>
          <div className={`p-2 rounded-lg ${colors[color]}`}>
            <Icon className="h-4 w-4" />
          </div>
        </div>
        <p className="text-2xl font-bold text-foreground">{value}</p>
        {sub && <p className="text-xs text-muted-foreground mt-1">{sub}</p>}
      </CardContent>
    </Card>
  )
}

/* ─── Page ──────────────────────────────────────────── */
export default function CrowdMonitoringPage() {
  const [zones, setZones] = useState<ZoneCrowd[]>([])
  const [stats, setStats] = useState<CrowdStats | null>(null)
  const [alerts, setAlerts] = useState<ZoneCrowd[]>([])
  const [loading, setLoading] = useState(true)
  const [lastRefresh, setLastRefresh] = useState<Date | null>(null)
  const [selectedZone, setSelectedZone] = useState<ZoneCrowd | null>(null)
  const [forecast, setForecast] = useState<any[]>([])
  const [forecastLoading, setForecastLoading] = useState(false)

  const fetchAll = useCallback(async () => {
    setLoading(true)
    try {
      const [zData, sData, aData] = await Promise.all([
        crowdAPI.getCurrentAll(),
        crowdAPI.getStats(),
        crowdAPI.getAlerts(),
      ])
      setZones(Array.isArray(zData) ? zData : [])
      setStats(sData ?? null)
      setAlerts(Array.isArray(aData) ? aData : [])
      setLastRefresh(new Date())
    } catch (err) {
      toast.error(errorMessage(err, "Could not load crowd data."))
    } finally {
      setLoading(false)
    }
  }, [])

  const loadForecast = async (zone: ZoneCrowd) => {
    setSelectedZone(zone)
    setForecastLoading(true)
    try {
      const data = await crowdAPI.getZoneForecast(zone.zoneId)
      setForecast(data.forecast ?? [])
    } catch (err) {
      setForecast([])
      toast.error(errorMessage(err, "Could not load the forecast."))
    } finally {
      setForecastLoading(false)
    }
  }

  useEffect(() => {
    fetchAll()
    const interval = setInterval(fetchAll, 60_000)
    return () => clearInterval(interval)
  }, [fetchAll])

  return (
    <div className="space-y-6 p-4 lg:p-6 text-foreground">

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
            <Activity className="h-6 w-6 text-orange-600 dark:text-orange-400" />
            Crowd Density Monitor
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            AI-driven real-time crowd density predictions across all zones
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs text-muted-foreground flex items-center gap-1">
            <Clock className="h-3.5 w-3.5" />
            {lastRefresh ? `Refreshed ${lastRefresh.toLocaleTimeString()}` : "Loading…"}
          </span>
          <Button
            onClick={fetchAll}
            disabled={loading}
            size="sm"
            variant="outline"
            className="border-border text-foreground/80 hover:text-foreground hover:bg-muted gap-2"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>
      </div>

      {/* Stats Row */}
      {stats && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard icon={MapPin} label="Total Zones" value={stats.totalZones} sub="active coverage" color="indigo" />
          <StatCard icon={Users} label="Avg Density" value={`${(stats.averageDensity * 100).toFixed(1)}%`} sub="across all zones" color="orange" />
          <StatCard icon={TrendingUp} label="Peak Density" value={`${(stats.maxDensity * 100).toFixed(1)}%`} sub="highest zone" color="red" />
          <StatCard icon={AlertTriangle} label="High Risk Zones" value={stats.riskBreakdown.CRITICAL + stats.riskBreakdown.HIGH} sub={`${stats.riskBreakdown.CRITICAL} critical`} color="red" />
        </div>
      )}

      {/* Risk Breakdown strip */}
      {stats && (
        <div className="grid grid-cols-4 gap-3">
          {(["CRITICAL", "HIGH", "MEDIUM", "LOW"] as const).map((r) => (
            <div key={r} className={`rounded-xl border px-4 py-3 ${RISK_STYLES[r]}`}>
              <p className="text-xs font-semibold uppercase tracking-wider opacity-70">{r}</p>
              <p className="text-2xl font-bold mt-0.5">{stats.riskBreakdown[r]}</p>
              <p className="text-xs opacity-60">zones</p>
            </div>
          ))}
        </div>
      )}

      {/* Active Alerts */}
      {alerts.length > 0 && (
        <Card className="bg-red-500/10 border-red-500/20">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold text-red-600 dark:text-red-400 flex items-center gap-2">
              <Zap className="h-4 w-4" /> Active Crowd Alerts ({alerts.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {alerts.slice(0, 5).map((a) => (
              <div key={a.zoneId} className="flex items-center justify-between py-2 border-b border-border last:border-0">
                <div className="flex items-center gap-3">
                  <span className={`text-xs font-bold px-2 py-0.5 rounded border ${RISK_STYLES[a.riskLevel]}`}>{a.riskLevel}</span>
                  <div>
                    <p className="text-sm font-medium text-foreground">{a.zoneName}</p>
                    <p className="text-xs text-muted-foreground">{a.factors.slice(0, 2).join(" · ")}</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-sm font-bold text-foreground">{(a.density * 100).toFixed(0)}%</p>
                  <p className="text-xs text-muted-foreground">~{a.estimatedCount.toLocaleString()} people</p>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Main layout: zone list + forecast */}
      <div className="grid lg:grid-cols-3 gap-6">
        {/* Zone list */}
        <div className="lg:col-span-2">
          <Card className="bg-card border-border">
            <CardHeader>
              <CardTitle className="text-base text-foreground flex items-center gap-2">
                <BarChart3 className="h-5 w-5 text-indigo-400" />
                All Zones — Current Density
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 max-h-[500px] overflow-y-auto pr-1">
              {loading ? (
                <div className="flex items-center justify-center h-32 text-muted-foreground text-sm">Loading zones…</div>
              ) : zones.map((z) => (
                <button
                  key={z.zoneId}
                  onClick={() => loadForecast(z)}
                  className={`w-full text-left rounded-xl p-3 transition-all duration-200 hover:bg-muted ${selectedZone?.zoneId === z.zoneId ? "bg-muted ring-1 ring-indigo-500/40" : "bg-muted/60"}`}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <div className="flex items-center gap-2">
                      <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${RISK_STYLES[z.riskLevel]}`}>{z.riskLevel}</span>
                      <span className="text-sm font-medium text-foreground truncate max-w-[180px]">{z.zoneName}</span>
                      <span className="text-xs text-muted-foreground">{z.zoneType}</span>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-xs text-muted-foreground">{(z.density * 100).toFixed(0)}%</span>
                      <Eye className="h-3.5 w-3.5 text-indigo-400 opacity-0 group-hover:opacity-100" />
                    </div>
                  </div>
                  <div className="w-full bg-muted rounded-full h-1.5">
                    <div
                      className={`h-1.5 rounded-full transition-all duration-500 ${DENSITY_BAR_COLOR(z.density)}`}
                      style={{ width: `${z.density * 100}%` }}
                    />
                  </div>
                  {z.factors.length > 0 && (
                    <p className="text-[10px] text-muted-foreground mt-1">{z.factors.slice(0, 2).join(" · ")}</p>
                  )}
                </button>
              ))}
            </CardContent>
          </Card>
        </div>

        {/* Forecast panel */}
        <div className="lg:col-span-1">
          <Card className="bg-card border-border h-full">
            <CardHeader>
              <CardTitle className="text-base text-foreground flex items-center gap-2">
                <TrendingUp className="h-5 w-5 text-orange-600 dark:text-orange-400" />
                24h Forecast
              </CardTitle>
              {selectedZone && (
                <p className="text-xs text-muted-foreground mt-0.5 truncate">{selectedZone.zoneName}</p>
              )}
            </CardHeader>
            <CardContent>
              {!selectedZone ? (
                <div className="flex flex-col items-center justify-center h-48 text-muted-foreground text-sm gap-2">
                  <BarChart3 className="h-8 w-8 opacity-50" />
                  <p>Select a zone to view forecast</p>
                </div>
              ) : forecastLoading ? (
                <div className="flex items-center justify-center h-48 text-muted-foreground text-sm">Loading forecast…</div>
              ) : (
                <div className="space-y-1 max-h-[420px] overflow-y-auto">
                  {forecast.map((f: any) => (
                    <div key={f.hour} className="flex items-center gap-2 py-1">
                      <span className="text-xs text-muted-foreground w-12 shrink-0 font-mono">{f.time}</span>
                      <div className="flex-1 bg-muted rounded-full h-2">
                        <div
                          className={`h-2 rounded-full ${DENSITY_BAR_COLOR(f.density)}`}
                          style={{ width: `${f.density * 100}%` }}
                        />
                      </div>
                      <span className="text-xs text-muted-foreground w-9 text-right font-mono">{(f.density * 100).toFixed(0)}%</span>
                      <span className={`text-[10px] font-semibold w-14 text-right ${f.riskLevel === "CRITICAL" ? "text-red-600 dark:text-red-400" : f.riskLevel === "HIGH" ? "text-orange-600 dark:text-orange-400" : f.riskLevel === "MEDIUM" ? "text-yellow-600 dark:text-yellow-400" : "text-emerald-600 dark:text-emerald-400"}`}>{f.riskLevel}</span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

    </div>
  )
}
