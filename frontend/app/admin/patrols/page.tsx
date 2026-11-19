"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import { Bot, Car, Download, Megaphone, Plus, RefreshCw, Sparkles, Users } from "lucide-react"
import { VStack, HStack } from "@astryxdesign/core/Stack"
import { Grid } from "@astryxdesign/core/Grid"
import { Card } from "@astryxdesign/core/Card"
import { Heading, Text } from "@astryxdesign/core/Text"
import { Button } from "@astryxdesign/core/Button"
import { Icon } from "@astryxdesign/core/Icon"
import { TabList, Tab } from "@astryxdesign/core/TabList"
import { Table, proportional, pixel, type TableColumn } from "@astryxdesign/core/Table"
import { DateInput } from "@astryxdesign/core/DateInput"
import { TimeInput } from "@astryxdesign/core/TimeInput"
import { Selector } from "@astryxdesign/core/Selector"
import { MultiSelector } from "@astryxdesign/core/MultiSelector"
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl"
import { Dialog, DialogHeader } from "@astryxdesign/core/Dialog"
import { AlertDialog } from "@astryxdesign/core/AlertDialog"
import { Collapsible } from "@astryxdesign/core/Collapsible"
import { List, ListItem } from "@astryxdesign/core/List"
import { ProgressBar } from "@astryxdesign/core/ProgressBar"
import { MoreMenu } from "@astryxdesign/core/MoreMenu"
import { Banner } from "@astryxdesign/core/Banner"
import { Token } from "@astryxdesign/core/Token"
import CityMap, { type LatLng } from "@/components/city-map"
import PatrolDetailsDialog, { type PatrolDialogSection } from "@/components/patrol-details-dialog"
import { BasisNote, CardsSkeleton, EmptyState, ErrorState, LevelToken, ListSkeleton, Page, PageSection, StatCard, StatusToken, type Driver } from "@/components/page-states"
import { alertsAPI, errorMessage, officersAPI, patrolsAPI, predictionsAPI, zonesAPI } from "@/lib/api"
import { formatDateTime, percent, titleCase } from "@/lib/format"
import { toast } from "@/lib/notify"
import type { Patrol, PoliceOfficer, Zone } from "@/app/api/index"
import type { LikelyCrime, Outlook } from "@/types/ai"
import type { ISODateString } from "@astryxdesign/core/Calendar"
import type { ISOTimeString } from "@astryxdesign/core/TimeInput"

interface SlotPrediction {
  slot_start: string
  slot_end: string
  slot_label: string
  zone_id: string
  zone_name: string
  zone_type: string
  predicted_category: string
  confidence: number
  risk_level: string
  combined_risk: number
  patrol_priority: number
  top_driver: string
  drivers: Driver[]
  likely_crimes: LikelyCrime[]
}

interface Recommendation {
  patrol_id: number
  name: string
  assigned_zones: { zone_id: string; zone_name: string; risk_level: string; combined_risk: number; why: string }[]
  time_slot: string
  start_time: string
  end_time: string
  predicted_crimes: string[]
  total_risk_score: number
  recommended_officers: number
  checkpoints: { id: number; name: string; detail?: string; lat: number; lng: number; incidents?: number }[]
  route_coords: number[][]
  route_km: number
  reasons: string[]
}

interface DayPlan {
  date: string
  is_holiday: boolean
  holiday_name: string | null
  weather: string
  total_predictions: number
  high_risk_count: number
  time_slots: { slot_start: string; slot_end: string; slot_label: string; hour: number; predictions: SlotPrediction[] }[]
  patrol_recommendations: Recommendation[]
  model_info: { model_type: string; version: string; last_trained: string }
}

type TabKey = "plan" | "patrols" | "coverage"
type StatusFilter = "all" | "ACTIVE" | "PAUSED" | "COMPLETED"

const todayLocal = (): ISODateString => {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, "0")
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` as ISODateString
}

const levelOf = (score: number) => (score >= 0.55 ? "Critical" : score >= 0.42 ? "High" : score >= 0.3 ? "Medium" : "Low")

export default function PatrolManagement() {
  const [tab, setTab] = useState<TabKey>("plan")
  const [patrols, setPatrols] = useState<Patrol[]>([])
  const [zones, setZones] = useState<Zone[]>([])
  const [officers, setOfficers] = useState<PoliceOfficer[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [date, setDate] = useState(todayLocal)
  const [plan, setPlan] = useState<DayPlan | null>(null)
  const [planLoading, setPlanLoading] = useState(false)
  const [planError, setPlanError] = useState<string | null>(null)
  const [generating, setGenerating] = useState<"plain" | "assign" | null>(null)
  const [slotIndex, setSlotIndex] = useState(0)
  const [outlook, setOutlook] = useState<Outlook | null>(null)
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all")
  const [dialog, setDialog] = useState<{ patrol: Patrol; section: PatrolDialogSection } | null>(null)
  const [creating, setCreating] = useState(false)
  const [confirmSend, setConfirmSend] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [p, z, o, ol] = await Promise.all([patrolsAPI.getAll(), zonesAPI.getAll(), officersAPI.getAll(), predictionsAPI.getOutlook(4, 30)])
      setPatrols(Array.isArray(p) ? p : [])
      setZones(Array.isArray(z) ? z : [])
      setOfficers(Array.isArray(o) ? o : [])
      setOutlook(ol)
    } catch (err) {
      setError(errorMessage(err, "Could not load patrols."))
    } finally {
      setLoading(false)
    }
  }, [])

  const loadPlan = useCallback(async (d: string) => {
    setPlanLoading(true)
    setPlanError(null)
    try {
      const data: DayPlan = await predictionsAPI.getDayPredictions(d, 10)
      setPlan(data)
      const hour = new Date().getHours()
      setSlotIndex(d === todayLocal() ? Math.min(11, Math.floor(hour / 2)) : 0)
    } catch (err) {
      setPlanError(errorMessage(err, "Could not load the AI plan."))
    } finally {
      setPlanLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])
  useEffect(() => {
    if (tab === "plan") loadPlan(date)
  }, [tab, date, loadPlan])

  const generate = async (autoAssign: boolean) => {
    setGenerating(autoAssign ? "assign" : "plain")
    try {
      const res = await predictionsAPI.generatePatrols(date, plan?.patrol_recommendations.length || 10, autoAssign)
      toast.success(res?.message ?? "AI patrols created")
      await load()
      setTab("patrols")
    } catch (err) {
      toast.error(errorMessage(err, "Could not create the patrols."))
    } finally {
      setGenerating(null)
    }
  }

  const exportCSV = () => {
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`
    const rows = [
      ["Patrol", "Status", "Zone", "Lead officer", "Team", "Scheduled start", "Scheduled end", "Checkpoints done", "Checkpoints total", "Reasons"],
      ...patrols.map((p) => [
        p.patrolNumber, p.status, p.zone?.name ?? "", p.leadOfficer?.name ?? "", p.officers.map((o) => o.name || o.email).join("; "),
        p.scheduledStart ?? "", p.scheduledEnd ?? "", p.completedCheckpoints, p.totalCheckpoints,
        ((p.routeData as { reasons?: string[] } | null)?.reasons ?? []).join(" | "),
      ]),
    ]
    const url = URL.createObjectURL(new Blob(["﻿" + rows.map((r) => r.map(esc).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" }))
    const a = document.createElement("a")
    a.href = url
    a.download = `patrol-plan-${date}.csv`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 5000)
  }

  const sendPlan = async () => {
    const active = patrols.filter((p) => p.status === "ACTIVE").length
    try {
      await alertsAPI.create({
        type: "PATROL",
        priority: "MEDIUM",
        message: `Patrol plan updated: ${active} active patrol${active === 1 ? "" : "s"}. Check your assignment and route.`,
      })
      toast.success("Plan sent to all patrol units")
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  const activeCount = patrols.filter((p) => p.status === "ACTIVE").length
  const onDuty = new Set(patrols.filter((p) => p.status === "ACTIVE").flatMap((p) => p.officers.map((o) => o.id)))
  const availableOfficers = officers.filter((o) => o.status === "ACTIVE" && !onDuty.has(o.id)).length
  const shownPatrols = statusFilter === "all" ? patrols : patrols.filter((p) => p.status === statusFilter)

  return (
    <Page
      title="Patrols"
      description="Plan the day from the AI forecast, assign officers and keep every high-risk zone covered."
      actions={
        <>
          <Button label="Export CSV" variant="secondary" size="sm" icon={<Icon icon={Download} size="sm" />} onClick={exportCSV} isDisabled={!patrols.length} />
          <Button label="Notify units" variant="secondary" size="sm" icon={<Icon icon={Megaphone} size="sm" />} onClick={() => setConfirmSend(true)} />
          <Button label="New patrol" size="sm" variant="primary" icon={<Icon icon={Plus} size="sm" />} onClick={() => setCreating(true)} />
        </>
      }
    >
      {error && !patrols.length ? (
        <ErrorState message={error} onRetry={load} />
      ) : loading && !patrols.length ? (
        <CardsSkeleton count={4} />
      ) : (
        <Grid columns={{ minWidth: 150, repeat: "fit" }} gap={4}>
          <StatCard label="Active patrols" value={activeCount} hint={`${patrols.length} in total`} icon={Car} tone="blue" />
          <StatCard label="Officers on duty" value={onDuty.size} hint={`${availableOfficers} available`} icon={Users} />
          <StatCard
            label="Coverage gaps"
            value={outlook?.coverageGaps.length ?? 0}
            hint={outlook?.coverageGaps.length ? outlook.coverageGaps.join(", ") : "All high-risk zones covered"}
            icon={Bot}
            tone={outlook?.coverageGaps.length ? "orange" : "green"}
          />
          <StatCard label="Zones" value={zones.length} hint="Monitored by the model" icon={Sparkles} />
        </Grid>
      )}

      <TabList value={tab} onChange={(v) => setTab(v as TabKey)} hasDivider>
        <Tab value="plan" label="Plan the day" />
        <Tab value="patrols" label={`Patrols (${patrols.length})`} />
        <Tab value="coverage" label="Coverage" />
      </TabList>

      {tab === "plan" && (
        <VStack gap={6}>
          <HStack gap={4} vAlign="end" wrap="wrap" hAlign="between">
            <HStack gap={4} vAlign="end" wrap="wrap">
              <DateInput label="Plan for" value={date} onChange={(v) => v && setDate(v)} />
              {plan && (
                <VStack gap={0.5}>
                  <Text type="supporting">
                    {plan.is_holiday ? `${plan.holiday_name} (public holiday). ` : ""}
                    {plan.weather === "rain" ? "Monsoon season: rain expected. " : ""}
                    {plan.high_risk_count} zone-windows forecast High or Critical.
                  </Text>
                  <Text type="supporting">Model: {plan.model_info.model_type}</Text>
                </VStack>
              )}
            </HStack>
            <HStack gap={2}>
              <Button label="Refresh plan" variant="secondary" icon={<Icon icon={RefreshCw} size="sm" />} isLoading={planLoading} onClick={() => loadPlan(date)} />
              <Button label="Create patrols" variant="secondary" isLoading={generating === "plain"} isDisabled={!plan || !!generating} onClick={() => generate(false)} />
              <Button label="Create and assign officers" variant="primary" isLoading={generating === "assign"} isDisabled={!plan || !!generating} onClick={() => generate(true)} />
            </HStack>
          </HStack>

          {planError ? (
            <ErrorState message={planError} onRetry={() => loadPlan(date)} />
          ) : !plan || planLoading ? (
            <ListSkeleton rows={5} />
          ) : (
            <>
              <PageSection
                title="Recommended patrols"
                description="One patrol per two-hour window, ordered by risk. Each one says why it was chosen and puts stops on past incident clusters."
              >
                {plan.patrol_recommendations.length === 0 ? (
                  <EmptyState icon={Car} title="No recommendations" description="The model found no windows that need extra patrols." />
                ) : (
                  <VStack gap={3}>
                    {plan.patrol_recommendations.map((r, i) => (
                      <Card key={r.patrol_id} padding={0}>
                        <Collapsible
                          defaultIsOpen={i === 0}
                          trigger={
                            <HStack gap={3} vAlign="center" wrap="wrap" padding={4}>
                              <VStack gap={0.5}>
                                <Text type="label">{r.name}</Text>
                                <Text type="supporting">
                                  {r.start_time.slice(11, 16)} to {r.end_time.slice(11, 16)} · {r.assigned_zones.map((z) => z.zone_name).join(", ")}
                                </Text>
                              </VStack>
                              <LevelToken level={levelOf(r.total_risk_score)} suffix={percent(r.total_risk_score)} />
                              <Token label={`${r.recommended_officers} officer${r.recommended_officers > 1 ? "s" : ""}`} size="sm" />
                              <Token label={`${r.checkpoints.length} stops, ${r.route_km} km`} size="sm" />
                            </HStack>
                          }
                        >
                          <Grid columns={{ minWidth: 320, repeat: "fit" }} gap={6} className="p-4 pt-0">
                            <VStack gap={3}>
                              <Heading level={4}>Why</Heading>
                              <List listStyle="disc" density="compact" edge="flush">
                                {r.reasons.map((reason, k) => <ListItem key={k} label={<Text type="body">{reason}</Text>} />)}
                              </List>
                              {r.predicted_crimes.length > 0 && (
                                <HStack gap={1.5} wrap="wrap" vAlign="center">
                                  <Text type="supporting">Watch for:</Text>
                                  {r.predicted_crimes.map((c) => <Token key={c} label={c} size="sm" color="gray" />)}
                                </HStack>
                              )}
                            </VStack>
                            <VStack gap={3}>
                              <CityMap
                                className="h-56"
                                markers={r.checkpoints.map((c, k) => ({
                                  id: `s-${k}`,
                                  position: [c.lat, c.lng] as LatLng,
                                  color: "#2563eb",
                                  radius: 10,
                                  label: String(k + 1),
                                  tooltip: `Stop ${k + 1}: ${c.name}`,
                                  popup: { title: `${k + 1}. ${c.name}`, subtitle: c.detail },
                                }))}
                                legend={{ title: "Map key", items: [{ color: "#2563eb", label: "Stop, in walking order", shape: "number" }, { color: "#3b82f6", label: "Route", shape: "line" }], note: "Stops sit on past incident clusters." }}
                                polylines={r.route_coords.length > 1 ? [{ id: "route", points: r.route_coords as LatLng[], color: "#3b82f6" }] : []}
                                fitToData
                                ariaLabel={`Route for ${r.name}`}
                              />
                              <List listStyle="decimal" density="compact" edge="flush">
                                {r.checkpoints.map((c) => <ListItem key={c.id} label={c.name} description={c.detail} />)}
                              </List>
                            </VStack>
                          </Grid>
                        </Collapsible>
                      </Card>
                    ))}
                  </VStack>
                )}
              </PageSection>

              <PageSection title="Risk by time window" description="Top zones for the selected two-hour window, ranked by patrol priority.">
                <Selector
                  label="Time window"
                  value={String(slotIndex)}
                  onChange={(v) => setSlotIndex(Number(v))}
                  options={plan.time_slots.map((s, i) => ({ value: String(i), label: `${s.slot_start} to ${s.slot_end} (${s.slot_label})` }))}
                  width={320}
                />
                <SlotTable rows={plan.time_slots[slotIndex]?.predictions ?? []} />
              </PageSection>
            </>
          )}
        </VStack>
      )}

      {tab === "patrols" && (
        <VStack gap={4}>
          <SegmentedControl label="Filter by status" value={statusFilter} onChange={(v) => setStatusFilter(v as StatusFilter)} size="sm">
            <SegmentedControlItem value="all" label="All" />
            <SegmentedControlItem value="ACTIVE" label="Active" />
            <SegmentedControlItem value="PAUSED" label="Paused" />
            <SegmentedControlItem value="COMPLETED" label="Completed" />
          </SegmentedControl>
          {shownPatrols.length === 0 ? (
            <EmptyState icon={Car} title="No patrols here" description="Create one, or generate the day's plan from the AI forecast." />
          ) : (
            <Card padding={0}>
              <PatrolTable patrols={shownPatrols} onOpen={(patrol, section) => setDialog({ patrol, section })} />
            </Card>
          )}
        </VStack>
      )}

      {tab === "coverage" && (
        <VStack gap={4}>
          {outlook?.coverageGaps.length ? (
            <Banner status="warning" title={`No active patrol in ${outlook.coverageGaps.join(", ")}`} description="Forecast High or Critical in the next four hours." collapsible={false} />
          ) : (
            <Banner status="success" title="Every zone forecast High or Critical has an active patrol." collapsible={false} />
          )}
          <Card padding={0}>
            <CoverageTable zones={zones} patrols={patrols} outlook={outlook} />
          </Card>
        </VStack>
      )}

      <PatrolDetailsDialog
        patrol={dialog?.patrol ?? null}
        open={!!dialog}
        onOpenChange={(o) => !o && setDialog(null)}
        zones={zones}
        officers={officers}
        section={dialog?.section}
        onSaved={load}
      />
      <NewPatrolDialog open={creating} onOpenChange={setCreating} zones={zones} officers={officers} onCreated={load} />
      <AlertDialog
        isOpen={confirmSend}
        onOpenChange={setConfirmSend}
        title="Notify all patrol units?"
        description={`Every officer gets an alert that the plan changed (${activeCount} active patrol${activeCount === 1 ? "" : "s"}).`}
        actionLabel="Send"
        onAction={async () => {
          await sendPlan()
          setConfirmSend(false)
        }}
      />
    </Page>
  )
}

interface SlotRow extends Record<string, unknown> {
  id: string
  zone: string
  level: string
  risk: number
  crime: string
  why: string
  priority: number
}

function SlotTable({ rows }: { rows: SlotPrediction[] }) {
  const data: SlotRow[] = rows.map((p) => ({
    id: p.zone_id,
    zone: p.zone_name,
    level: p.risk_level,
    risk: p.combined_risk,
    crime: p.likely_crimes?.[0]?.crime ?? p.predicted_category,
    why: p.top_driver || "",
    priority: p.patrol_priority,
  }))
  const columns: TableColumn<SlotRow>[] = [
    { key: "zone", header: "Zone", width: proportional(1, { minWidth: 140 }) },
    { key: "level", header: "Risk", width: pixel(130), renderCell: (r) => <LevelToken level={r.level} suffix={percent(r.risk)} /> },
    { key: "crime", header: "Most likely", width: proportional(1, { minWidth: 120 }) },
    { key: "why", header: "Main reason", width: proportional(2, { minWidth: 220 }), renderCell: (r) => <Text type="supporting">{r.why}</Text> },
    { key: "priority", header: "Priority", width: pixel(90), align: "end", renderCell: (r) => <Text type="body" hasTabularNumbers>{percent(r.priority)}</Text> },
  ]
  return <Table<SlotRow> data={data} columns={columns} idKey="id" density="compact" verticalAlign="top" />
}

interface PatrolRow extends Record<string, unknown> {
  id: string
  patrol: Patrol
}

function PatrolTable({ patrols, onOpen }: { patrols: Patrol[]; onOpen: (p: Patrol, s: PatrolDialogSection) => void }) {
  const data: PatrolRow[] = patrols.map((p) => ({ id: p.id, patrol: p }))
  const columns: TableColumn<PatrolRow>[] = [
    {
      key: "number",
      header: "Patrol",
      width: proportional(1, { minWidth: 150 }),
      renderCell: ({ patrol: p }) => (
        <VStack gap={0}>
          <Text type="label">{p.patrolNumber}</Text>
          <Text type="supporting">{(p.routeData as { time_slot?: string; patrolType?: string } | null)?.time_slot ?? (p.routeData as { patrolType?: string } | null)?.patrolType ?? "Manual"}</Text>
        </VStack>
      ),
    },
    { key: "status", header: "Status", width: pixel(110), renderCell: ({ patrol: p }) => <StatusToken status={p.status} /> },
    { key: "zone", header: "Zone", width: proportional(1, { minWidth: 120 }), renderCell: ({ patrol: p }) => p.zone?.name ?? "-" },
    {
      key: "team",
      header: "Team",
      width: proportional(1, { minWidth: 150 }),
      renderCell: ({ patrol: p }) => (
        <VStack gap={0}>
          <Text type="body">{p.leadOfficer?.name ?? "No lead"}</Text>
          <Text type="supporting">{p.officers.length} officer{p.officers.length === 1 ? "" : "s"}</Text>
        </VStack>
      ),
    },
    { key: "schedule", header: "Scheduled", width: proportional(1, { minWidth: 140 }), renderCell: ({ patrol: p }) => (p.scheduledStart ? formatDateTime(p.scheduledStart) : "-") },
    {
      key: "progress",
      header: "Stops",
      width: pixel(130),
      renderCell: ({ patrol: p }) => (
        <VStack gap={1}>
          <Text type="supporting" hasTabularNumbers>{p.completedCheckpoints} of {p.totalCheckpoints || 0}</Text>
          <ProgressBar label="Stops visited" isLabelHidden value={p.totalCheckpoints ? (p.completedCheckpoints / p.totalCheckpoints) * 100 : 0} />
        </VStack>
      ),
    },
    {
      key: "actions",
      header: "",
      width: pixel(56),
      align: "end",
      renderCell: ({ patrol: p }) => (
        <MoreMenu
          label={`Actions for ${p.patrolNumber}`}
          alignment="end"
          items={[
            { id: "details", label: "Details and why", onClick: () => onOpen(p, "details") },
            { id: "route", label: "Route map", onClick: () => onOpen(p, "route") },
            { id: "assign", label: "Assign officers", onClick: () => onOpen(p, "assign") },
          ]}
        />
      ),
    },
  ]
  return <Table<PatrolRow> data={data} columns={columns} idKey="id" hasHover density="balanced" />
}

interface CoverageRow extends Record<string, unknown> {
  id: string
  zone: string
  level: string
  risk: number
  time: string
  patrols: number
  officers: number
  reason: string
}

function CoverageTable({ zones, patrols, outlook }: { zones: Zone[]; patrols: Patrol[]; outlook: Outlook | null }) {
  const byZone = new Map((outlook?.zones ?? []).map((z) => [z.zoneId, z]))
  const data: CoverageRow[] = zones
    .map((z) => {
      const active = patrols.filter((p) => p.status === "ACTIVE" && p.zoneId === z.id)
      const o = byZone.get(z.id)
      return {
        id: z.id,
        zone: z.name,
        level: o?.riskLevel ?? "Low",
        risk: o?.combinedRisk ?? 0,
        time: o?.time ?? "-",
        patrols: active.length,
        officers: new Set(active.flatMap((p) => p.officers.map((x) => x.id))).size,
        reason: o?.drivers.find((d) => d.effect === "up")?.detail ?? "",
      }
    })
    .sort((a, b) => b.risk - a.risk)
  const columns: TableColumn<CoverageRow>[] = [
    { key: "zone", header: "Zone", width: proportional(1, { minWidth: 140 }) },
    { key: "level", header: "Next 4 h", width: pixel(140), renderCell: (r) => <LevelToken level={r.level} suffix={percent(r.risk)} /> },
    { key: "time", header: "Peak", width: pixel(80) },
    {
      key: "patrols",
      header: "Active patrols",
      width: pixel(140),
      renderCell: (r) =>
        r.patrols ? (
          <Text type="body">{r.patrols} ({r.officers} officer{r.officers === 1 ? "" : "s"})</Text>
        ) : (
          <Token label="None" color={r.level === "High" || r.level === "Critical" ? "red" : "gray"} size="sm" />
        ),
    },
    { key: "reason", header: "Main reason", width: proportional(2, { minWidth: 220 }), renderCell: (r) => <Text type="supporting">{r.reason}</Text> },
  ]
  return (
    <VStack gap={2}>
      <Table<CoverageRow> data={data} columns={columns} idKey="id" density="compact" verticalAlign="top" />
      <BasisNote>Risk is the highest hourly forecast in the next four hours. A zone counts as covered when it has an active patrol.</BasisNote>
    </VStack>
  )
}

function NewPatrolDialog({
  open,
  onOpenChange,
  zones,
  officers,
  onCreated,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  zones: Zone[]
  officers: PoliceOfficer[]
  onCreated: () => void
}) {
  const [zoneId, setZoneId] = useState("")
  const [team, setTeam] = useState<string[]>([])
  const [day, setDay] = useState<ISODateString | undefined>(todayLocal())
  const [time, setTime] = useState<ISOTimeString | undefined>(undefined)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (open) {
      setZoneId("")
      setTeam([])
      setDay(todayLocal())
      setTime(undefined)
    }
  }, [open])

  const submit = async () => {
    if (!zoneId) return toast.error("Choose a zone.")
    setSaving(true)
    try {
      const p = await patrolsAPI.create({
        zoneId,
        officerIds: team,
        leadOfficerId: team[0],
        scheduledStart: day && time ? `${day}T${time.slice(0, 5)}` : undefined,
      })
      toast.success(`Patrol ${p.patrolNumber} created`)
      onOpenChange(false)
      onCreated()
    } catch (err) {
      toast.error(errorMessage(err, "Could not create the patrol."))
    } finally {
      setSaving(false)
    }
  }

  const active = officers.filter((o) => o.status === "ACTIVE")
  return (
    <Dialog isOpen={open} onOpenChange={onOpenChange} width={520} purpose="form">
      <DialogHeader title="New patrol" subtitle="For AI-planned routes with stops on hotspots, use Plan the day or the Hotspots page." onOpenChange={onOpenChange} />
      <VStack gap={4}>
        <Selector label="Zone" value={zoneId} onChange={setZoneId} hasSearch placeholder="Choose a zone" options={zones.map((z) => ({ value: z.id, label: z.name }))} />
        <MultiSelector
          label="Officers"
          description="The first officer you pick leads the patrol."
          options={active.map((o) => ({ value: o.id, label: o.name || o.email }))}
          value={team}
          onChange={setTeam}
          triggerDisplay="badges"
          hasSearch
          isOptional
        />
        <HStack gap={3} wrap="wrap">
          <DateInput label="Start date" value={day} onChange={setDay} isOptional />
          <TimeInput label="Start time" value={time} onChange={setTime} isOptional hourFormat="24h" />
        </HStack>
        <HStack gap={2} hAlign="end">
          <Button label="Cancel" variant="secondary" onClick={() => onOpenChange(false)} />
          <Button label="Create patrol" variant="primary" isLoading={saving} onClick={submit} />
        </HStack>
      </VStack>
    </Dialog>
  )
}
