"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { toast } from "sonner"
import {
  AlertTriangle, Car, Loader2, MapPin, Maximize, MessageSquare, Minimize, Navigation, Phone, RefreshCw, Send, Signal,
  User, Video, VideoOff,
} from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import CityMap, { type MapMarker } from "@/components/city-map"
import { patrolMapLayers } from "@/components/patrol-details-dialog"
import { alertsAPI, errorMessage, patrolsAPI } from "@/lib/api"
import { timeAgo, titleCase } from "@/lib/format"
import type { Patrol, SignalStrength } from "@/app/api/index"

const POLL_MS = 30_000

function signalColor(signal: SignalStrength) {
  switch (signal) {
    case "STRONG": return "text-emerald-600 dark:text-emerald-400"
    case "MEDIUM": return "text-amber-600 dark:text-amber-400"
    case "WEAK": return "text-destructive"
    default: return "text-muted-foreground"
  }
}

const isRecording = (p: Patrol) => p.bodycamStatus === "RECORDING"

export default function LiveMonitoring() {
  const [patrols, setPatrols] = useState<Patrol[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [updatedAt, setUpdatedAt] = useState<string | null>(null)
  const [fullscreen, setFullscreen] = useState(false)
  const [message, setMessage] = useState<{ target: "all" | "selected"; text: string; priority: string } | null>(null)
  const [sending, setSending] = useState(false)
  const mapBoxRef = useRef<HTMLDivElement>(null)

  const fetchPatrols = useCallback(async () => {
    try {
      setLoading(true)
      const data: Patrol[] = await patrolsAPI.getActive()
      setPatrols(data)
      setSelectedId((cur) => (cur && data.some((p) => p.id === cur) ? cur : data[0]?.id ?? null))
      setError(null)
      setUpdatedAt(new Date().toISOString())
    } catch (err) {
      setError(errorMessage(err, "Could not load active patrols."))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchPatrols()
    const interval = setInterval(() => {
      if (document.visibilityState === "visible") fetchPatrols()
    }, POLL_MS)
    return () => clearInterval(interval)
  }, [fetchPatrols])

  useEffect(() => {
    const onChange = () => setFullscreen(document.fullscreenElement === mapBoxRef.current)
    document.addEventListener("fullscreenchange", onChange)
    return () => document.removeEventListener("fullscreenchange", onChange)
  }, [])

  const selected = patrols.find((p) => p.id === selectedId) ?? null
  const lead = selected?.leadOfficer ?? selected?.officers.find((o) => o.id === selected?.leadOfficerId) ?? null
  const contactPhone = lead?.phone || selected?.officers.find((o) => o.phone)?.phone || null

  const layers = useMemo(() => {
    const base = patrolMapLayers(selected)
    const others: MapMarker[] = patrols
      .filter((p) => p.id !== selected?.id && p.currentLat != null && p.currentLng != null)
      .map((p) => ({
        id: `unit-${p.id}`,
        position: [p.currentLat as number, p.currentLng as number],
        color: isRecording(p) ? "#22c55e" : "#64748b",
        radius: 9,
        tooltip: p.patrolNumber,
        onClick: () => setSelectedId(p.id),
        popup: {
          title: p.patrolNumber,
          subtitle: p.zone?.name ?? "No zone",
          rows: [["Body-cam", titleCase(p.bodycamStatus)], ["Updated", timeAgo(p.lastLocationUpdate)]] as [string, string][],
        },
      }))
    return { ...base, markers: [...base.markers, ...others] }
  }, [patrols, selected])

  const tracked = patrols.filter((p) => p.currentLat != null && p.currentLng != null).length
  const recording = patrols.filter(isRecording).length

  const toggleFullscreen = async () => {
    const el = mapBoxRef.current
    if (!el) return
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else if (el.requestFullscreen) await el.requestFullscreen()
      else toast.error("Full screen is not supported in this browser.")
    } catch {
      toast.error("Full screen is not available here.")
    }
  }

  const alertSelected = async () => {
    if (!selected) return
    try {
      await alertsAPI.createEmergency(`Control room alert for patrol ${selected.patrolNumber}: respond immediately`, selected.id, selected.zoneId || undefined)
      toast.success(`Emergency alert sent to ${selected.patrolNumber}`)
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  const alertAll = async () => {
    if (!confirm("Send an emergency alert to all patrols?")) return
    try {
      await alertsAPI.createEmergency("Emergency alert to all patrols from the control room")
      toast.success("Emergency alert sent to all patrols")
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  const sendMessage = async () => {
    if (!message) return
    const text = message.text.trim()
    if (text.length < 3) return toast.error("Write a message first.")
    setSending(true)
    try {
      const toSelected = message.target === "selected" && selected
      await alertsAPI.create({
        type: "PATROL",
        priority: message.priority,
        message: toSelected ? `[${selected.patrolNumber}] ${text}` : `[All patrols] ${text}`,
        patrolId: toSelected ? selected.id : undefined,
        zoneId: toSelected ? selected.zoneId || undefined : undefined,
        metadata: { source: "monitoring", broadcast: !toSelected },
      })
      toast.success(toSelected ? `Message sent to ${selected.patrolNumber}` : "Message broadcast to all patrols")
      setMessage(null)
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setSending(false)
    }
  }

  if (loading && patrols.length === 0 && !error) {
    return (
      <div className="flex min-h-[400px] items-center justify-center p-4 lg:p-6">
        <RefreshCw className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    )
  }

  return (
    <div className="space-y-6 p-4 lg:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Live Monitoring</h1>
          <p className="text-muted-foreground">Patrol tracking and body-cam status{updatedAt ? ` · updated ${timeAgo(updatedAt)}` : ""}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span className="flex items-center gap-2 text-sm text-muted-foreground">
            <span className="h-2 w-2 animate-pulse rounded-full bg-red-500" /> {recording} recording
          </span>
          <span className="flex items-center gap-2 text-sm text-muted-foreground">
            <Navigation className="h-4 w-4" /> {tracked}/{patrols.length} tracked
          </span>
          <Button variant="outline" size="sm" onClick={fetchPatrols} disabled={loading} className="gap-2">
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Refresh
          </Button>
        </div>
      </div>

      {error && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
          <span>{error}</span>
          <Button size="sm" variant="outline" onClick={fetchPatrols}>Retry</Button>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card className="overflow-hidden">
            <CardContent className="p-0">
              <div ref={mapBoxRef} className="relative bg-background">
                <CityMap
                  className={fullscreen ? "h-[100dvh]" : "h-[360px] sm:h-[440px]"}
                  markers={layers.markers}
                  polylines={layers.polylines}
                  polygons={layers.polygons}
                  fitToData
                  ariaLabel="Active patrol locations"
                />
                {selected && (
                  <div className="pointer-events-none absolute bottom-3 left-3 right-16 z-[1000] flex flex-wrap gap-2">
                    <span className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold shadow ${isRecording(selected) ? "bg-red-600 text-white" : "bg-card text-muted-foreground"}`}>
                      {isRecording(selected) ? <><span className="h-2 w-2 animate-pulse rounded-full bg-white" /> REC</> : <><VideoOff className="h-3.5 w-3.5" /> Body-cam {titleCase(selected.bodycamStatus).toLowerCase()}</>}
                    </span>
                    <span className="rounded-full bg-card px-3 py-1 text-xs font-medium text-foreground shadow">
                      {selected.patrolNumber} · {selected.zone?.name || "No zone"}
                    </span>
                  </div>
                )}
                <Button
                  variant="secondary"
                  size="icon"
                  onClick={toggleFullscreen}
                  aria-label={fullscreen ? "Exit full screen" : "Full screen map"}
                  className="absolute right-3 top-3 z-[1000] shadow"
                >
                  {fullscreen ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
                </Button>
              </div>

              <div className="flex flex-col gap-3 border-t border-border p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 text-sm">
                  {selected ? (
                    <>
                      <p className="font-medium text-foreground">{selected.patrolNumber}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {selected.lastLocationUpdate ? `Position ${timeAgo(selected.lastLocationUpdate)}` : "Location not shared yet"}
                        {" · "}
                        <span className={signalColor(selected.signalStrength)}>Signal {titleCase(selected.signalStrength).toLowerCase()}</span>
                      </p>
                    </>
                  ) : (
                    <p className="text-muted-foreground">Select a patrol to see its route.</p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button variant="outline" size="sm" className="gap-2" disabled={!selected}
                    onClick={() => setMessage({ target: "selected", text: "", priority: "MEDIUM" })}>
                    <MessageSquare className="h-4 w-4" /> Message
                  </Button>
                  {contactPhone ? (
                    <Button variant="outline" size="sm" className="gap-2" asChild>
                      <a href={`tel:${contactPhone.replace(/[^\d+]/g, "")}`}><Phone className="h-4 w-4" /> Call</a>
                    </Button>
                  ) : (
                    <Button variant="outline" size="sm" className="gap-2" disabled title="No phone number on file for this unit">
                      <Phone className="h-4 w-4" /> Call
                    </Button>
                  )}
                  <Button variant="outline" size="sm" className="gap-2 text-destructive hover:text-destructive" onClick={alertSelected} disabled={!selected}>
                    <AlertTriangle className="h-4 w-4" /> Alert
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Active Patrols ({patrols.length})</CardTitle>
            </CardHeader>
            <CardContent className="max-h-[420px] space-y-2 overflow-y-auto">
              {patrols.length === 0 ? (
                <div className="py-6 text-center text-sm text-muted-foreground">
                  <Car className="mx-auto mb-2 h-8 w-8 opacity-40" />
                  No active patrols. <Link href="/admin/patrols" className="font-medium text-primary hover:underline">Plan one</Link>.
                </div>
              ) : (
                patrols.map((patrol) => (
                  <button
                    key={patrol.id}
                    onClick={() => setSelectedId(patrol.id)}
                    aria-pressed={selected?.id === patrol.id}
                    className={`flex w-full items-center gap-3 rounded-lg border p-3 text-left transition-colors ${
                      selected?.id === patrol.id ? "border-primary bg-primary/5" : "border-border hover:bg-muted/50"
                    }`}
                  >
                    <div className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${isRecording(patrol) ? "bg-emerald-500/10" : "bg-muted"}`}>
                      {isRecording(patrol) ? <Video className="h-5 w-5 text-emerald-600 dark:text-emerald-400" /> : <Car className="h-5 w-5 text-muted-foreground" />}
                      {isRecording(patrol) && <span className="absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full border-2 border-card bg-red-500" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-medium text-foreground">{patrol.patrolNumber}</p>
                        <span className={`rounded-full px-2 py-0.5 text-[11px] ${isRecording(patrol) ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400" : "bg-muted text-muted-foreground"}`}>
                          {titleCase(patrol.bodycamStatus)}
                        </span>
                      </div>
                      <p className="truncate text-xs text-muted-foreground">{patrol.zone?.name || "No zone"}</p>
                      <p className="flex items-center gap-1 truncate text-xs text-muted-foreground">
                        <MapPin className="h-3 w-3 shrink-0" />
                        {patrol.currentLat != null ? `Seen ${timeAgo(patrol.lastLocationUpdate)}` : "No location yet"}
                      </p>
                    </div>
                  </button>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Quick Actions</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <Button variant="outline" className="w-full justify-start gap-2" onClick={() => setMessage({ target: "all", text: "", priority: "MEDIUM" })}>
                <MessageSquare className="h-4 w-4" /> Broadcast message
              </Button>
              <Button variant="outline" className="w-full justify-start gap-2 text-destructive hover:text-destructive" onClick={alertAll}>
                <AlertTriangle className="h-4 w-4" /> Emergency alert to all
              </Button>
            </CardContent>
          </Card>

          {selected && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Patrol Details</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <Row label="Unit" value={selected.patrolNumber} />
                <Row label="Zone" value={selected.zone?.name || "No zone"} />
                <Row label="Started" value={timeAgo(selected.startTime)} />
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Signal</span>
                  <span className={`flex items-center gap-1 ${signalColor(selected.signalStrength)}`}>
                    <Signal className="h-3 w-3" /> {titleCase(selected.signalStrength)}
                  </span>
                </div>
                <Row label="Checkpoints" value={`${selected.completedCheckpoints}/${selected.totalCheckpoints || "-"}`} />
                <div className="border-t border-border pt-2">
                  <p className="mb-2 text-xs text-muted-foreground">Officers on duty</p>
                  {selected.officers.length === 0 ? (
                    <p className="text-muted-foreground">No officers assigned.</p>
                  ) : (
                    selected.officers.map((officer) => (
                      <div key={officer.id} className="flex items-center gap-2 py-1">
                        <User className="h-4 w-4 text-muted-foreground" />
                        <span className="text-foreground">{officer.name || officer.email}</span>
                        {officer.id === selected.leadOfficerId && <span className="rounded bg-primary/10 px-1.5 text-[10px] font-semibold uppercase text-primary">Lead</span>}
                      </div>
                    ))
                  )}
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      <Dialog open={!!message} onOpenChange={(o) => { if (!o && !sending) setMessage(null) }}>
        {message && (
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>{message.target === "selected" && selected ? `Message ${selected.patrolNumber}` : "Broadcast to all patrols"}</DialogTitle>
              <DialogDescription>The message appears in the officers&apos; alert feed.</DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div className="space-y-2">
                <Label>Priority</Label>
                <Select value={message.priority} onValueChange={(v) => setMessage({ ...message, priority: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {["LOW", "MEDIUM", "HIGH"].map((p) => <SelectItem key={p} value={p}>{titleCase(p)}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="mon-msg">Message</Label>
                  <span className="text-xs text-muted-foreground">{message.text.length}/500</span>
                </div>
                <Textarea id="mon-msg" rows={4} maxLength={500} autoFocus value={message.text}
                  onChange={(e) => setMessage({ ...message, text: e.target.value })}
                  placeholder="e.g. Increase visibility near the station exit until 22:00." />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" disabled={sending} onClick={() => setMessage(null)}>Cancel</Button>
              <Button disabled={sending || message.text.trim().length < 3} onClick={sendMessage}>
                {sending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />} Send
              </Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
    </div>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right font-medium text-foreground">{value}</span>
    </div>
  )
}
