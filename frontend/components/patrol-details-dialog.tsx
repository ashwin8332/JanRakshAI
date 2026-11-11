"use client"

import React, { useEffect, useMemo, useState } from "react"
import { toast } from "sonner"
import { Loader2, MapPin, Navigation, Users, Video } from "lucide-react"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Label } from "@/components/ui/label"
import { Progress } from "@/components/ui/progress"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import CityMap, { type LatLng, type MapMarker, type MapPolyline, type MapPolygon, zonePoints } from "@/components/city-map"
import { errorMessage, patrolsAPI } from "@/lib/api"
import { formatDateTime, timeAgo, titleCase } from "@/lib/format"
import type { Patrol, PoliceOfficer, Zone } from "@/app/api/index"

export type PatrolDialogSection = "details" | "route" | "assign"

const NONE = "__none__"
const STATUSES = ["ACTIVE", "PAUSED", "COMPLETED", "CANCELLED"] as const

export function patrolMapLayers(patrol: Patrol | null) {
  const checkpoints = (patrol?.checkpoints ?? []) as { lat?: number; lng?: number; name?: string }[]
  const points = checkpoints
    .filter((c) => Number.isFinite(c?.lat) && Number.isFinite(c?.lng))
    .map((c) => [c.lat as number, c.lng as number] as LatLng)
  const done = patrol?.completedCheckpoints ?? 0
  const markers: MapMarker[] = checkpoints.flatMap((c, i) =>
    Number.isFinite(c?.lat) && Number.isFinite(c?.lng)
      ? [{
          id: `cp-${i}`,
          position: [c.lat as number, c.lng as number] as LatLng,
          color: i < done ? "#22c55e" : i === done ? "#3b82f6" : "#94a3b8",
          radius: 7,
          popup: { title: c.name || `Checkpoint ${i + 1}`, rows: [["Status", i < done ? "Visited" : i === done ? "Next" : "Pending"]] as [string, string][] },
        }]
      : [],
  )
  if (patrol?.currentLat != null && patrol?.currentLng != null) {
    markers.push({
      id: "unit",
      position: [patrol.currentLat, patrol.currentLng],
      color: "#f97316",
      radius: 11,
      popup: {
        title: patrol.patrolNumber,
        subtitle: "Last reported position",
        rows: [["Updated", timeAgo(patrol.lastLocationUpdate)]] as [string, string][],
      },
    })
  }
  const polylines: MapPolyline[] = points.length > 1 ? [{ id: "route", points, color: "#3b82f6" }] : []
  const polygons: MapPolygon[] = patrol?.zone
    ? [{ id: "zone", points: zonePoints(patrol.zone.coords), color: "#6366f1", fillOpacity: 0.1, tooltip: patrol.zone.name }]
    : []
  return { markers, polylines, polygons }
}

export default function PatrolDetailsDialog({
  patrol,
  open,
  onOpenChange,
  zones,
  officers,
  section = "details",
  onSaved,
}: {
  patrol: Patrol | null
  open: boolean
  onOpenChange: (open: boolean) => void
  zones: Zone[]
  officers: PoliceOfficer[]
  section?: PatrolDialogSection
  onSaved?: () => void
}) {
  const [status, setStatus] = useState<string>("ACTIVE")
  const [zoneId, setZoneId] = useState<string>(NONE)
  const [lead, setLead] = useState<string>(NONE)
  const [team, setTeam] = useState<string[]>([])
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!patrol || !open) return
    setStatus(patrol.status)
    setZoneId(patrol.zoneId ?? NONE)
    setLead(patrol.leadOfficerId ?? NONE)
    setTeam(patrol.officers.map((o) => o.id))
  }, [patrol, open])

  const layers = useMemo(() => patrolMapLayers(patrol), [patrol])
  const activeOfficers = officers.filter((o) => o.status === "ACTIVE")

  if (!patrol) return null
  const total = patrol.totalCheckpoints || 0
  const done = patrol.completedCheckpoints || 0

  const save = async () => {
    setSaving(true)
    try {
      await patrolsAPI.update(patrol.id, {
        status,
        zoneId: zoneId === NONE ? null : zoneId,
        leadOfficerId: lead === NONE ? null : lead,
        officerIds: Array.from(new Set([...(lead === NONE ? [] : [lead]), ...team])),
      })
      toast.success(`Patrol ${patrol.patrolNumber} updated`)
      onSaved?.()
      onOpenChange(false)
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  const toggleMember = (id: string) =>
    setTeam((t) => (t.includes(id) ? t.filter((x) => x !== id) : [...t, id]))

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex flex-wrap items-center gap-2">
            <span className="font-mono">{patrol.patrolNumber}</span>
            <Badge variant="outline">{titleCase(patrol.status)}</Badge>
          </DialogTitle>
          <DialogDescription>
            {patrol.zone?.name ?? "No zone"} · started {timeAgo(patrol.startTime)}
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-3 text-sm sm:grid-cols-3">
          <div className="rounded-lg border border-border p-3">
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><Navigation className="h-3.5 w-3.5" /> Checkpoints</p>
            <p className="mt-1 font-semibold">{done}/{total || "—"}</p>
            <Progress value={total ? (done / total) * 100 : 0} className="mt-2 h-1.5" />
          </div>
          <div className="rounded-lg border border-border p-3">
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><Video className="h-3.5 w-3.5" /> Body-cam</p>
            <p className="mt-1 font-semibold">{titleCase(patrol.bodycamStatus)}</p>
          </div>
          <div className="rounded-lg border border-border p-3">
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><MapPin className="h-3.5 w-3.5" /> Last location</p>
            <p className="mt-1 font-semibold">{patrol.lastLocationUpdate ? timeAgo(patrol.lastLocationUpdate) : "Not shared yet"}</p>
          </div>
        </div>

        {section !== "assign" && (
          <CityMap
            className="h-64 sm:h-72"
            markers={layers.markers}
            polylines={layers.polylines}
            polygons={layers.polygons}
            fitToData
            ariaLabel={`Route of patrol ${patrol.patrolNumber}`}
          />
        )}

        {patrol.scheduledStart && (
          <p className="text-xs text-muted-foreground">
            Scheduled {formatDateTime(patrol.scheduledStart)}{patrol.scheduledEnd ? ` – ${formatDateTime(patrol.scheduledEnd)}` : ""}
          </p>
        )}

        <div className="space-y-4 rounded-xl border border-border p-4">
          <p className="flex items-center gap-2 text-sm font-semibold"><Users className="h-4 w-4 text-primary" /> Assignment</p>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label>Status</Label>
              <Select value={status} onValueChange={setStatus}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {STATUSES.map((s) => <SelectItem key={s} value={s}>{titleCase(s)}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Zone</Label>
              <Select value={zoneId} onValueChange={setZoneId}>
                <SelectTrigger><SelectValue placeholder="Select zone" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>No zone</SelectItem>
                  {zones.map((z) => <SelectItem key={z.id} value={z.id}>{z.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Lead officer</Label>
              <Select value={lead} onValueChange={setLead}>
                <SelectTrigger><SelectValue placeholder="Select officer" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>No lead officer</SelectItem>
                  {activeOfficers.map((o) => <SelectItem key={o.id} value={o.id}>{o.name || o.email}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Team members</Label>
            {activeOfficers.length === 0 ? (
              <p className="text-sm text-muted-foreground">No active officers available.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {activeOfficers.map((o) => {
                  const on = team.includes(o.id) || lead === o.id
                  return (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() => toggleMember(o.id)}
                      disabled={lead === o.id}
                      aria-pressed={on}
                      className={`rounded-full border px-3 py-1 text-xs transition-colors ${on ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:bg-secondary"}`}
                    >
                      {o.name || o.email}
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Close</Button>
          <Button onClick={save} disabled={saving}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Save changes
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
