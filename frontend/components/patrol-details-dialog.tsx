"use client"

import React, { useEffect, useMemo, useState } from "react"
import { Dialog, DialogHeader } from "@astryxdesign/core/Dialog"
import { VStack, HStack } from "@astryxdesign/core/Stack"
import { Grid } from "@astryxdesign/core/Grid"
import { Heading, Text } from "@astryxdesign/core/Text"
import { Button } from "@astryxdesign/core/Button"
import { Selector } from "@astryxdesign/core/Selector"
import { MultiSelector } from "@astryxdesign/core/MultiSelector"
import { ProgressBar } from "@astryxdesign/core/ProgressBar"
import { MetadataList, MetadataListItem } from "@astryxdesign/core/MetadataList"
import { List, ListItem } from "@astryxdesign/core/List"
import { Divider } from "@astryxdesign/core/Divider"
import CityMap, { type LatLng, type MapLegend, type MapMarker, type MapPolyline, type MapPolygon, zonePoints } from "@/components/city-map"
import { StatusToken } from "@/components/page-states"
import { errorMessage, patrolsAPI } from "@/lib/api"
import { formatDateTime, timeAgo, titleCase } from "@/lib/format"
import { toast } from "@/lib/notify"
import type { Patrol, PoliceOfficer, Zone } from "@/app/api/index"

export type PatrolDialogSection = "details" | "route" | "assign"

const NONE = "__none__"
const STATUSES = ["ACTIVE", "PAUSED", "COMPLETED", "CANCELLED"] as const

interface Checkpoint {
  lat?: number
  lng?: number
  name?: string
  detail?: string
  incidents?: number
}

export const PATROL_LEGEND: MapLegend = {
  title: "Map key",
  items: [
    { color: "#16a34a", label: "Stop visited", shape: "number" },
    { color: "#2563eb", label: "Next stop", shape: "number" },
    { color: "#64748b", label: "Stop to visit", shape: "number" },
    { color: "#f97316", label: "Unit's last position" },
    { color: "#2563eb", label: "Walking route, in order", shape: "line" },
    { color: "#6366f1", label: "Patrol zone", shape: "area" },
  ],
}

export function patrolMapLayers(patrol: Patrol | null) {
  const checkpoints = (patrol?.checkpoints ?? []) as Checkpoint[]
  const points = checkpoints
    .filter((c) => Number.isFinite(c?.lat) && Number.isFinite(c?.lng))
    .map((c) => [c.lat as number, c.lng as number] as LatLng)
  const done = patrol?.completedCheckpoints ?? 0
  const markers: MapMarker[] = checkpoints.flatMap((c, i) =>
    Number.isFinite(c?.lat) && Number.isFinite(c?.lng)
      ? [{
          id: `cp-${i}`,
          position: [c.lat as number, c.lng as number] as LatLng,
          color: i < done ? "#16a34a" : i === done ? "#2563eb" : "#64748b",
          radius: 10,
          label: String(i + 1),
          tooltip: `Stop ${i + 1}: ${c.name || ""}`,
          popup: {
            title: c.name || `Stop ${i + 1}`,
            subtitle: c.detail,
            rows: [["Status", i < done ? "Visited" : i === done ? "Next" : "Pending"]] as [string, string][],
          },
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
  const route = (patrol.routeData ?? {}) as { reasons?: string[]; route_km?: number; time_slot?: string; recommended_officers?: number; patrolType?: string }
  const checkpoints = (patrol.checkpoints ?? []) as Checkpoint[]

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

  const officerOptions = activeOfficers.map((o) => ({ value: o.id, label: o.name || o.email }))

  return (
    <Dialog isOpen={open} onOpenChange={onOpenChange} width={760} purpose="form">
      <DialogHeader
        title={`Patrol ${patrol.patrolNumber}`}
        subtitle={`${patrol.zone?.name ?? "No zone"} · started ${timeAgo(patrol.startTime)}${route.patrolType ? ` · ${route.patrolType}` : ""}`}
        onOpenChange={onOpenChange}
        endContent={<StatusToken status={patrol.status} />}
      />
      <VStack gap={5}>
        <Grid columns={{ minWidth: 160, repeat: "fit" }} gap={4}>
          <VStack gap={1}>
            <Text type="supporting">Checkpoints</Text>
            <Text type="label">{done} of {total || "-"}</Text>
            <ProgressBar label="Checkpoint progress" isLabelHidden value={total ? (done / total) * 100 : 0} />
          </VStack>
          <VStack gap={1}>
            <Text type="supporting">Body-cam</Text>
            <Text type="label">{titleCase(patrol.bodycamStatus)}</Text>
          </VStack>
          <VStack gap={1}>
            <Text type="supporting">Last location</Text>
            <Text type="label">{patrol.lastLocationUpdate ? timeAgo(patrol.lastLocationUpdate) : "Not shared yet"}</Text>
          </VStack>
          {route.route_km != null && (
            <VStack gap={1}>
              <Text type="supporting">Route length</Text>
              <Text type="label">{route.route_km} km between stops</Text>
            </VStack>
          )}
        </Grid>

        {section !== "assign" && (
          <CityMap className="h-64 sm:h-72" legend={PATROL_LEGEND} markers={layers.markers} polylines={layers.polylines} polygons={layers.polygons} fitToData ariaLabel={`Route of patrol ${patrol.patrolNumber}`} />
        )}

        {route.reasons?.length ? (
          <VStack gap={2}>
            <Heading level={4}>Why this patrol</Heading>
            <List listStyle="disc" density="compact" edge="flush">
              {route.reasons.map((r, i) => <ListItem key={i} label={<Text type="body">{r}</Text>} />)}
            </List>
          </VStack>
        ) : null}

        {section !== "assign" && checkpoints.length > 0 && (
          <VStack gap={2}>
            <Heading level={4}>Stops</Heading>
            <List listStyle="decimal" density="compact" edge="flush" hasDividers>
              {checkpoints.map((c, i) => (
                <ListItem
                  key={i}
                  label={c.name || `Stop ${i + 1}`}
                  description={c.detail}
                  endContent={<StatusToken status={i < done ? "completed" : i === done ? "active" : "pending"} />}
                />
              ))}
            </List>
          </VStack>
        )}

        {(patrol.scheduledStart || patrol.scheduledEnd) && (
          <MetadataList columns={2}>
            {patrol.scheduledStart && <MetadataListItem label="Scheduled start">{formatDateTime(patrol.scheduledStart)}</MetadataListItem>}
            {patrol.scheduledEnd && <MetadataListItem label="Scheduled end">{formatDateTime(patrol.scheduledEnd)}</MetadataListItem>}
          </MetadataList>
        )}

        <Divider />

        <VStack gap={4}>
          <Heading level={4}>Assignment</Heading>
          <Grid columns={{ minWidth: 200, repeat: "fit" }} gap={4}>
            <Selector label="Status" value={status} onChange={setStatus} options={STATUSES.map((s) => ({ value: s, label: titleCase(s) }))} />
            <Selector
              label="Zone"
              value={zoneId}
              onChange={setZoneId}
              hasSearch
              options={[{ value: NONE, label: "No zone" }, ...zones.map((z) => ({ value: z.id, label: z.name }))]}
            />
            <Selector
              label="Lead officer"
              value={lead}
              onChange={setLead}
              options={[{ value: NONE, label: "No lead officer" }, ...officerOptions]}
            />
          </Grid>
          <MultiSelector
            label="Team"
            description={activeOfficers.length ? "The lead officer is always part of the team." : "No active officers available."}
            options={officerOptions}
            value={team.filter((id) => id !== lead)}
            onChange={setTeam}
            triggerDisplay="badges"
            hasSearch
            isDisabled={!activeOfficers.length}
          />
        </VStack>

        <HStack gap={2} hAlign="end">
          <Button label="Close" variant="secondary" onClick={() => onOpenChange(false)} />
          <Button label="Save changes" variant="primary" isLoading={saving} onClick={save} />
        </HStack>
      </VStack>
    </Dialog>
  )
}
