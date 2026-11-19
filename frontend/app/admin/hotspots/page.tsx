"use client"

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { Car, Flame, Layers, MapPin, RefreshCw, Search } from "lucide-react"
import { VStack, HStack } from "@astryxdesign/core/Stack"
import { Grid, GridSpan } from "@astryxdesign/core/Grid"
import { Card } from "@astryxdesign/core/Card"
import { Heading, Text } from "@astryxdesign/core/Text"
import { Button } from "@astryxdesign/core/Button"
import { Icon } from "@astryxdesign/core/Icon"
import { TextInput } from "@astryxdesign/core/TextInput"
import { Selector } from "@astryxdesign/core/Selector"
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl"
import { List, ListItem } from "@astryxdesign/core/List"
import { MetadataList, MetadataListItem } from "@astryxdesign/core/MetadataList"
import { ProgressBar } from "@astryxdesign/core/ProgressBar"
import { Divider } from "@astryxdesign/core/Divider"
import { Spinner } from "@astryxdesign/core/Spinner"
import CityMap, { type HeatPoint, type LatLng, type MapLegend, type MapMarker, type MapPolygon, RISK_LEGEND, levelColor, zoneCenter, zonePoints } from "@/components/city-map"
import { BasisNote, DriverList, EmptyState, ErrorState, LevelToken, ListSkeleton, Page, PageSection, type Driver } from "@/components/page-states"
import { RiskTimeline } from "@/components/risk-timeline"
import { errorMessage, hotspotsAPI, patrolsAPI, predictionsAPI, zonesAPI } from "@/lib/api"
import { percent, titleCase } from "@/lib/format"
import { toast } from "@/lib/notify"
import type { Zone } from "@/app/api/index"
import type { LikelyCrime, Outlook, OutlookZone } from "@/types/ai"

interface Crime {
  id: number
  timestamp: string
  hour: number
  zoneId: string
  latitude: number
  longitude: number
  category: string
  subtype: string
  severity: number
}

interface Summary {
  totalCrimes: number
  byZone: Record<string, { count: number; avgSeverity: number }>
}

interface TimelineHour {
  hour: number
  time: string
  risk_level: string
  combined_risk: number
  confidence: number
  predicted_category: string
  drivers: Driver[]
  likely_crimes: LikelyCrime[]
  history: { incidentsAtHour: number; zoneTotal: number; years: number }
  basis: string
}

interface Cluster {
  lat: number
  lng: number
  count: number
  topCrime: string
  topCrimeShare: number
  avgSeverity: number
}

type Layer = "heat" | "incidents" | "zones"
type LevelFilter = "all" | "critical" | "high" | "medium" | "low"

const SEVERITY_COLOR = ["#22c55e", "#22c55e", "#eab308", "#f97316", "#ef4444"]

const ZONE_ITEMS = RISK_LEGEND.map((r) => ({ ...r, label: `${r.label} risk this hour`, shape: "area" as const }))
const LEGENDS: Record<"heat" | "incidents" | "zones", MapLegend> = {
  heat: { title: "Heatmap", heat: { low: "Few past incidents", high: "Many" }, items: ZONE_ITEMS, note: "Colour shows where past incidents concentrate, weighted by severity. Zone outlines show risk this hour." },
  incidents: {
    title: "Incidents",
    items: [
      { color: "#22c55e", label: "Severity 1 (minor)" },
      { color: "#eab308", label: "Severity 2" },
      { color: "#f97316", label: "Severity 3" },
      { color: "#ef4444", label: "Severity 4 (violent)" },
      ...ZONE_ITEMS,
    ],
    note: "Each dot is one past incident. Select a dot for details.",
  },
  zones: { title: "Zones", items: ZONE_ITEMS, note: "Select a zone for its forecast and reasons." },
}

function HotspotsInner() {
  const router = useRouter()
  const params = useSearchParams()
  const [zones, setZones] = useState<Zone[]>([])
  const [summary, setSummary] = useState<Summary | null>(null)
  const [now, setNow] = useState<Outlook | null>(null)
  const [crimes, setCrimes] = useState<Crime[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [layer, setLayer] = useState<Layer>("heat")
  const [query, setQuery] = useState("")
  const [levelFilter, setLevelFilter] = useState<LevelFilter>("all")
  const selectedId = params.get("zone")

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [z, s, o, c] = await Promise.all([
        zonesAPI.getAll(),
        hotspotsAPI.getCrimesSummary(),
        predictionsAPI.getOutlook(1, 30),
        hotspotsAPI.getCrimes(3000).catch(() => []),
      ])
      setZones(z)
      setSummary(s)
      setNow(o)
      setCrimes(c)
    } catch (err) {
      setError(errorMessage(err, "Could not load hotspot data."))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const nowByZone = useMemo(() => new Map((now?.zones ?? []).map((z) => [z.zoneId, z])), [now])
  const select = (id: string | null) => router.replace(id ? `/admin/hotspots?zone=${id}` : "/admin/hotspots", { scroll: false })

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase()
    return zones
      .map((z) => ({ zone: z, now: nowByZone.get(z.id), count: summary?.byZone?.[z.zoneId]?.count ?? 0 }))
      .filter((r) => !q || r.zone.name.toLowerCase().includes(q) || r.zone.type.toLowerCase().includes(q))
      .filter((r) => levelFilter === "all" || (r.now?.riskLevel ?? "").toLowerCase() === levelFilter)
      .sort((a, b) => (b.now?.combinedRisk ?? 0) - (a.now?.combinedRisk ?? 0))
  }, [zones, nowByZone, summary, query, levelFilter])

  const selected = zones.find((z) => z.id === selectedId) ?? null

  const heat: HeatPoint[] = useMemo(
    () => (layer === "heat" ? crimes.map((c) => [c.latitude, c.longitude, c.severity / 4] as HeatPoint) : []),
    [crimes, layer],
  )
  const markers: MapMarker[] = useMemo(() => {
    if (layer !== "incidents") return []
    const list = selected ? crimes.filter((c) => c.zoneId === selected.zoneId) : crimes.slice(0, 900)
    return list.map((c) => ({
      id: `c-${c.id}`,
      position: [c.latitude, c.longitude] as LatLng,
      color: SEVERITY_COLOR[c.severity] ?? "#94a3b8",
      radius: 3 + c.severity,
      popup: {
        title: titleCase(c.subtype),
        subtitle: titleCase(c.category),
        rows: [
          ["Date", (c.timestamp || "").split(" ")[0] || "-"],
          ["Hour", `${String(c.hour).padStart(2, "0")}:00`],
          ["Severity", `${c.severity} of 4`],
        ] as [string, string][],
      },
    }))
  }, [crimes, layer, selected])
  const polygons: MapPolygon[] = useMemo(
    () =>
      zones.map((z) => {
        const n = nowByZone.get(z.id)
        return {
          id: z.id,
          points: zonePoints(z.coords),
          color: levelColor(n?.riskLevel),
          fillOpacity: z.id === selectedId ? 0.35 : layer === "zones" ? 0.22 : 0.06,
          label: z.name,
          tooltip: `${z.name} · ${n ? `${n.riskLevel} ${percent(n.combinedRisk)}` : "no forecast"}`,
          onClick: () => select(z.id),
        }
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [zones, nowByZone, selectedId, layer],
  )
  const focus = useMemo(() => {
    const c = selected ? zoneCenter(selected.coords) : null
    return c ? { position: c, zoom: 16 } : null
  }, [selected])

  return (
    <Page
      title="Hotspots"
      description="Where crime concentrates, how risky each zone is this hour, and the evidence behind it."
      actions={<Button label="Refresh" variant="secondary" size="sm" icon={<Icon icon={RefreshCw} size="sm" />} isLoading={loading && zones.length > 0} onClick={load} />}
    >
      {error && !zones.length ? (
        <ErrorState message={error} onRetry={load} />
      ) : (
        <Grid columns={1} gap={6} className="lg:grid-cols-3">
          <GridSpan className="lg:col-span-2">
            <VStack gap={4}>
              <Card padding={0}>
                <VStack gap={0}>
                  <HStack gap={3} hAlign="between" vAlign="center" wrap="wrap" padding={3}>
                    <SegmentedControl label="Map layer" value={layer} onChange={(v) => setLayer(v as Layer)} size="sm">
                      <SegmentedControlItem value="heat" label="Heatmap" icon={<Icon icon={Flame} size="xsm" />} />
                      <SegmentedControlItem value="incidents" label="Incidents" icon={<Icon icon={MapPin} size="xsm" />} />
                      <SegmentedControlItem value="zones" label="Zones" icon={<Icon icon={Layers} size="xsm" />} />
                    </SegmentedControl>
                    <Text type="supporting">
                      {summary ? `${summary.totalCrimes.toLocaleString("en-IN")} incidents, 2024 to 2025` : "Loading"}
                      {layer === "incidents" && !selected ? ". Showing 900 sampled incidents; pick a zone to see all of its own." : ""}
                    </Text>
                  </HStack>
                  <CityMap
                    className="h-[420px] rounded-none border-0 lg:h-[560px]"
                    heat={heat}
                    markers={markers}
                    polygons={polygons}
                    focus={focus}
                    fitToData={!selected}
                    ariaLabel="Crime hotspot map"
                    legend={LEGENDS[layer]}
                  />
                </VStack>
              </Card>
              {selected && <ZoneDetail zone={selected} now={nowByZone.get(selected.id)} incidents={summary?.byZone?.[selected.zoneId]} onClose={() => select(null)} />}
            </VStack>
          </GridSpan>

          <Card>
            <PageSection title="Zones" description="Sorted by risk this hour. Select one for the explanation.">
              <HStack gap={2} wrap="wrap">
                <TextInput label="Search zones" isLabelHidden placeholder="Search by name or type" value={query} onChange={setQuery} startIcon={Search} hasClear width="100%" />
                <Selector
                  label="Risk level"
                  isLabelHidden
                  value={levelFilter}
                  onChange={(v) => setLevelFilter(v as LevelFilter)}
                  options={[
                    { value: "all", label: "All levels" },
                    { value: "critical", label: "Critical" },
                    { value: "high", label: "High" },
                    { value: "medium", label: "Medium" },
                    { value: "low", label: "Low" },
                  ]}
                  width="100%"
                />
              </HStack>
              {loading && !zones.length ? (
                <ListSkeleton rows={8} />
              ) : rows.length === 0 ? (
                <EmptyState icon={MapPin} title="No zones match" description="Clear the search or choose another level." />
              ) : (
                <VStack gap={0} isScrollable className="max-h-[600px]">
                <List hasDividers edge="flush" density="compact">
                  {rows.map(({ zone, now: n, count }) => (
                    <ListItem
                      key={zone.id}
                      isSelected={zone.id === selectedId}
                      onClick={() => select(zone.id)}
                      label={zone.name}
                      description={`${titleCase(zone.type)} · ${count.toLocaleString("en-IN")} past incidents`}
                      endContent={n ? <LevelToken level={n.riskLevel} suffix={percent(n.combinedRisk)} /> : undefined}
                    />
                  ))}
                </List>
                </VStack>
              )}
            </PageSection>
          </Card>
        </Grid>
      )}
    </Page>
  )
}

function ZoneDetail({
  zone,
  now,
  incidents,
  onClose,
}: {
  zone: Zone
  now?: OutlookZone
  incidents?: { count: number; avgSeverity: number }
  onClose: () => void
}) {
  const [timeline, setTimeline] = useState<TimelineHour[] | null>(null)
  const [clusters, setClusters] = useState<Cluster[] | null>(null)
  const [view, setView] = useState<"now" | "peak">("now")
  const [creating, setCreating] = useState(false)
  const hourNow = new Date().getHours()

  useEffect(() => {
    let alive = true
    setTimeline(null)
    setClusters(null)
    predictionsAPI.getZoneTimeline(zone.id).then((t) => alive && setTimeline(t.timeline)).catch(() => alive && setTimeline([]))
    hotspotsAPI.getClusters(zone.id, hourNow, 4, 4).then((c) => alive && setClusters(c.clusters)).catch(() => alive && setClusters([]))
    return () => {
      alive = false
    }
  }, [zone.id, hourNow])

  const peak = timeline?.reduce((a, b) => (b.combined_risk > a.combined_risk ? b : a), timeline[0])
  const shown = timeline ? (view === "peak" && peak ? peak : timeline[hourNow]) : null

  const planPatrol = async () => {
    if (!clusters?.length) return
    setCreating(true)
    try {
      const pad = (n: number) => String(n).padStart(2, "0")
      const d = new Date()
      const start = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(hourNow)}:00`
      const end = new Date(d.getTime() + 4 * 3600_000)
      const endStr = `${end.getFullYear()}-${pad(end.getMonth() + 1)}-${pad(end.getDate())}T${pad(end.getHours())}:00`
      const checkpoints = clusters.map((c, i) => ({
        id: i + 1,
        name: `${zone.name}: ${c.topCrime.toLowerCase()} cluster`,
        detail: `${c.count} past incidents here between ${pad(hourNow)}:00 and ${pad((hourNow + 4) % 24)}:00, mostly ${c.topCrime.toLowerCase()}.`,
        lat: c.lat,
        lng: c.lng,
        zone: zone.id,
        incidents: c.count,
      }))
      const patrol = await patrolsAPI.create({
        zoneId: zone.id,
        scheduledStart: start,
        scheduledEnd: endStr,
        checkpoints,
        totalCheckpoints: checkpoints.length,
        patrolType: "Hotspot response",
        routeData: {
          route_coords: checkpoints.map((c) => [c.lat, c.lng]),
          patrolType: "Hotspot response",
          reasons: [
            `Created from the hotspot view for ${zone.name}${now ? ` (${now.riskLevel} risk, ${percent(now.combinedRisk)})` : ""}.`,
            `Stops are the zone's busiest incident clusters for the next four hours.`,
          ],
        },
      })
      toast.success(`Patrol ${patrol.patrolNumber} created for ${zone.name}. Assign officers on the Patrols page.`)
    } catch (err) {
      toast.error(errorMessage(err, "Could not create the patrol."))
    } finally {
      setCreating(false)
    }
  }

  return (
    <Card>
      <VStack gap={4}>
        <HStack gap={3} hAlign="between" vAlign="start" wrap="wrap">
          <VStack gap={1}>
            <HStack gap={2} vAlign="center" wrap="wrap">
              <Heading level={2}>{zone.name}</Heading>
              {now && <LevelToken level={now.riskLevel} size="md" suffix={percent(now.combinedRisk)} />}
            </HStack>
            <Text type="supporting">
              {titleCase(zone.type)} · {incidents ? `${incidents.count.toLocaleString("en-IN")} past incidents, average severity ${incidents.avgSeverity} of 4` : "No incident history"}
            </Text>
          </VStack>
          <HStack gap={2}>
            <Button label="Plan patrol here" icon={<Icon icon={Car} size="sm" />} isLoading={creating} isDisabled={!clusters?.length} onClick={planPatrol} />
            <Button label="Close" variant="secondary" onClick={onClose} />
          </HStack>
        </HStack>

        <PageSection title="Risk across today" description="Each bar is one hour; the outlined bar is now.">
          {timeline === null ? (
            <Spinner label="Loading forecast" />
          ) : (
            <RiskTimeline
              label={`Risk by hour for ${zone.name}`}
              currentHour={hourNow}
              points={timeline.map((t) => ({ hour: t.hour, value: t.combined_risk, level: t.risk_level }))}
            />
          )}
        </PageSection>

        {shown && (
          <Grid columns={{ minWidth: 280, repeat: "fit" }} gap={6}>
            <VStack gap={3}>
              <HStack gap={2} hAlign="between" vAlign="center" wrap="wrap">
                <Heading level={3}>Why</Heading>
                <SegmentedControl label="Explain which hour" value={view} onChange={(v) => setView(v as "now" | "peak")} size="sm">
                  <SegmentedControlItem value="now" label={`Now (${shown && view === "now" ? shown.time : `${String(hourNow).padStart(2, "0")}:00`})`} />
                  <SegmentedControlItem value="peak" label={`Peak (${peak?.time ?? "-"})`} />
                </SegmentedControl>
              </HStack>
              <HStack gap={2} vAlign="center">
                <LevelToken level={shown.risk_level} suffix={percent(shown.combined_risk)} />
                <Text type="supporting">Model confidence {percent(shown.confidence)}</Text>
              </HStack>
              <DriverList drivers={shown.drivers} max={6} />
              <BasisNote>{shown.basis}</BasisNote>
            </VStack>

            <VStack gap={4}>
              <VStack gap={2}>
                <Heading level={4}>Most likely incidents</Heading>
                {shown.likely_crimes.length === 0 ? (
                  <Text type="supporting">No breakdown available.</Text>
                ) : (
                  shown.likely_crimes.map((c) => (
                    <VStack key={c.crime} gap={0.5}>
                      <HStack hAlign="between">
                        <Text type="body">{c.crime}</Text>
                        <Text type="supporting" hasTabularNumbers>{percent(c.share)}</Text>
                      </HStack>
                      <ProgressBar label={`${c.crime} share`} isLabelHidden value={c.share * 100} variant={c.expectedSeverity >= 3 ? "error" : "accent"} />
                    </VStack>
                  ))
                )}
              </VStack>
              <Divider />
              <VStack gap={2}>
                <Heading level={4}>Where, in the next 4 hours</Heading>
                {clusters === null ? (
                  <Spinner label="Finding clusters" />
                ) : clusters.length === 0 ? (
                  <Text type="supporting">No incident clusters recorded for these hours.</Text>
                ) : (
                  <List density="compact" edge="flush" listStyle="decimal">
                    {clusters.map((c, i) => (
                      <ListItem key={i} label={`${c.topCrime} cluster`} description={`${c.count} past incidents, ${percent(c.topCrimeShare)} of them ${c.topCrime.toLowerCase()}`} />
                    ))}
                  </List>
                )}
              </VStack>
              <Divider />
              <MetadataList columns={2}>
                <MetadataListItem label="Street lighting">{percent(zone.lighting)}</MetadataListItem>
                <MetadataListItem label="CCTV density">{percent(zone.cctvDensity)}</MetadataListItem>
                <MetadataListItem label="Police presence">{percent(zone.policeScore)}</MetadataListItem>
                <MetadataListItem label="Population density">{zone.popDensity.toLocaleString("en-IN")} / km²</MetadataListItem>
              </MetadataList>
            </VStack>
          </Grid>
        )}
      </VStack>
    </Card>
  )
}

export default function HotspotsPage() {
  return (
    <Suspense fallback={<ListSkeleton rows={6} />}>
      <HotspotsInner />
    </Suspense>
  )
}
