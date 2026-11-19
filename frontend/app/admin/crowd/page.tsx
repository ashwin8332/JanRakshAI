"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import { CalendarPlus, Megaphone, RadioTower, RefreshCw, Trash2, Users } from "lucide-react"
import { VStack, HStack } from "@astryxdesign/core/Stack"
import { Grid, GridSpan } from "@astryxdesign/core/Grid"
import { Card } from "@astryxdesign/core/Card"
import { Heading, Text } from "@astryxdesign/core/Text"
import { Button } from "@astryxdesign/core/Button"
import { IconButton } from "@astryxdesign/core/IconButton"
import { Icon } from "@astryxdesign/core/Icon"
import { Table, proportional, pixel, type TableColumn } from "@astryxdesign/core/Table"
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl"
import { MetadataList, MetadataListItem } from "@astryxdesign/core/MetadataList"
import { Dialog, DialogHeader } from "@astryxdesign/core/Dialog"
import { TextInput } from "@astryxdesign/core/TextInput"
import { TextArea } from "@astryxdesign/core/TextArea"
import { NumberInput } from "@astryxdesign/core/NumberInput"
import { Selector } from "@astryxdesign/core/Selector"
import { DateInput } from "@astryxdesign/core/DateInput"
import { TimeInput, type ISOTimeString } from "@astryxdesign/core/TimeInput"
import type { ISODateString } from "@astryxdesign/core/Calendar"
import { Token } from "@astryxdesign/core/Token"
import { Spinner } from "@astryxdesign/core/Spinner"
import { Divider } from "@astryxdesign/core/Divider"
import { BasisNote, CardsSkeleton, DriverList, EmptyState, ErrorState, LevelToken, Page, PageSection, StatCard } from "@/components/page-states"
import { RiskTimeline } from "@/components/risk-timeline"
import { crowdAPI, crowdEventsAPI, errorMessage, zonesAPI } from "@/lib/api"
import { useSession } from "@/lib/auth"
import { formatDateTime, percent, titleCase } from "@/lib/format"
import { toast } from "@/lib/notify"
import type { Zone } from "@/app/api/index"
import type { CrowdEstimate, CrowdEvent } from "@/types/ai"

interface CrowdStats {
  totalZones: number
  estimatedPeople: number
  riskBreakdown: Record<string, number>
  zonesWithFieldReports: number
  zonesWithEvents: number
}

interface ForecastHour extends CrowdEstimate {
  hour: number
  time: string
}

interface Forecast {
  zoneId: string
  zoneName: string
  date: string
  holiday: string | null
  capacity: number
  areaHectares: number
  peak: { time: string; density: number; estimatedCount: number; riskLevel: string }
  events: CrowdEvent[]
  forecast: ForecastHour[]
}

const REPORT_LEVELS = [
  { value: "0.25", label: "Quiet" },
  { value: "0.5", label: "Moderate" },
  { value: "0.75", label: "Busy" },
  { value: "0.95", label: "Packed" },
  { value: "1.2", label: "Overfull" },
]

const BASIS_TOKEN: Record<string, { label: string; color: "green" | "purple" | "gray" }> = {
  field: { label: "Field report", color: "green" },
  event: { label: "Planned event", color: "purple" },
  model: { label: "Typical day", color: "gray" },
}

export default function CrowdPage() {
  const session = useSession()
  const isAdmin = session?.user.role === "ADMIN"
  const [rows, setRows] = useState<CrowdEstimate[]>([])
  const [stats, setStats] = useState<CrowdStats | null>(null)
  const [events, setEvents] = useState<CrowdEvent[]>([])
  const [zones, setZones] = useState<Zone[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [addingEvent, setAddingEvent] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [r, s, e, z] = await Promise.all([crowdAPI.getCurrentAll(), crowdAPI.getStats(), crowdEventsAPI.list(), zonesAPI.getAll()])
      setRows(r)
      setStats(s)
      setEvents(e)
      setZones(z)
      setSelectedId((cur) => cur ?? r[0]?.zoneId ?? null)
    } catch (err) {
      setError(errorMessage(err, "Could not load crowd estimates."))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
    const id = setInterval(() => document.visibilityState === "visible" && load(), 120_000)
    return () => clearInterval(id)
  }, [load])

  const selected = rows.find((r) => r.zoneId === selectedId) ?? null
  const busy = rows.filter((r) => r.riskLevel === "HIGH" || r.riskLevel === "CRITICAL")

  const removeEvent = async (ev: CrowdEvent) => {
    if (!confirm(`Delete "${ev.name}"?`)) return
    try {
      await crowdEventsAPI.remove(ev.id)
      toast.success("Event deleted")
      load()
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  return (
    <Page
      title="Crowd"
      description="How full each zone is right now, what is driving it, and the events that will change it."
      actions={
        <>
          <Button label="Refresh" variant="secondary" size="sm" icon={<Icon icon={RefreshCw} size="sm" />} isLoading={loading && rows.length > 0} onClick={load} />
          {isAdmin && <Button label="Add event" variant="primary" size="sm" icon={<Icon icon={CalendarPlus} size="sm" />} onClick={() => setAddingEvent(true)} />}
        </>
      }
    >
      {error && !rows.length ? (
        <ErrorState message={error} onRetry={load} />
      ) : loading && !rows.length ? (
        <CardsSkeleton count={4} />
      ) : (
        <>
          <Grid columns={{ minWidth: 150, repeat: "fit" }} gap={4}>
            <StatCard label="People out now" value={(stats?.estimatedPeople ?? 0).toLocaleString("en-IN")} hint={`Across ${stats?.totalZones ?? 0} zones`} icon={Users} />
            <StatCard label="Busy zones" value={busy.length} hint="At 70% of comfortable capacity or more" icon={Megaphone} tone={busy.length ? "orange" : "green"} />
            <StatCard label="Field reports" value={stats?.zonesWithFieldReports ?? 0} hint="Zones reported in the last 90 min" icon={RadioTower} tone="teal" />
            <StatCard label="Events" value={events.length} hint={events.length ? `Next: ${events[0].name}` : "None planned"} icon={CalendarPlus} tone="purple" />
          </Grid>

          <Grid columns={1} gap={6} className="lg:grid-cols-5">
            <GridSpan className="lg:col-span-2">
              <Card padding={0}>
                <VStack gap={0}>
                  <VStack gap={0.5} padding={4}>
                    <Heading level={3}>Zones</Heading>
                    <Text type="supporting">Busiest first. Select a zone for its forecast and to report what you see.</Text>
                  </VStack>
                  <ZoneTable rows={rows} selectedId={selectedId} onSelect={setSelectedId} />
                </VStack>
              </Card>
            </GridSpan>
            <GridSpan className="lg:col-span-3">
              {selected ? <ZonePanel row={selected} onReported={load} /> : <EmptyState icon={Users} title="Select a zone" />}
            </GridSpan>
          </Grid>

          <PageSection title="Planned events" description="Expected attendance is spread over the zone's capacity while the event runs, and half of it in the hour before and after.">
            {events.length === 0 ? (
              <EmptyState icon={CalendarPlus} title="No upcoming events" description={isAdmin ? "Add festivals, rallies, matches or processions so the forecast accounts for them." : "Administrators add events here."} />
            ) : (
              <Card padding={0}>
                <EventsTable events={events} canDelete={isAdmin} onDelete={removeEvent} />
              </Card>
            )}
          </PageSection>
        </>
      )}
      <EventDialog open={addingEvent} onOpenChange={setAddingEvent} zones={zones} onCreated={load} />
    </Page>
  )
}

interface ZoneRow extends Record<string, unknown> {
  id: string
  row: CrowdEstimate
}

function ZoneTable({ rows, selectedId, onSelect }: { rows: CrowdEstimate[]; selectedId: string | null; onSelect: (id: string) => void }) {
  const data: ZoneRow[] = rows.map((r) => ({ id: r.zoneId, row: r }))
  const columns: TableColumn<ZoneRow>[] = [
    {
      key: "zone",
      header: "Zone",
      width: proportional(1, { minWidth: 130 }),
      renderCell: ({ row }) => (
        <Button
          label={row.zoneName}
          variant="ghost"
          size="sm"
          onClick={() => onSelect(row.zoneId)}
          aria-current={row.zoneId === selectedId ? "true" : undefined}
        />
      ),
    },
    { key: "level", header: "Now", width: pixel(130), renderCell: ({ row }) => <LevelToken level={row.riskLevel} suffix={percent(row.density)} /> },
    {
      key: "people",
      header: "People",
      width: pixel(110),
      align: "end",
      renderCell: ({ row }) => <Text type="body" hasTabularNumbers>{row.estimatedCount.toLocaleString("en-IN")}</Text>,
    },
  ]
  return <Table<ZoneRow> data={data} columns={columns} idKey="id" density="compact" hasHover />
}

function ZonePanel({ row, onReported }: { row: CrowdEstimate; onReported: () => void }) {
  const [forecast, setForecast] = useState<Forecast | null>(null)
  const [level, setLevel] = useState("0.75")
  const [sending, setSending] = useState(false)
  const hour = new Date().getHours()

  useEffect(() => {
    let alive = true
    setForecast(null)
    crowdAPI.getZoneForecast(row.zoneId).then((f) => alive && setForecast(f)).catch(() => alive && setForecast(null))
    return () => {
      alive = false
    }
  }, [row.zoneId, row.density])

  const report = async () => {
    setSending(true)
    try {
      await crowdAPI.submitReading(row.zoneId, Number(level))
      toast.success(`Report saved for ${row.zoneName}. It overrides the model for the next 90 minutes.`)
      onReported()
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setSending(false)
    }
  }

  const basis = BASIS_TOKEN[row.basis] ?? BASIS_TOKEN.model
  return (
    <Card>
      <VStack gap={5}>
        <HStack gap={2} vAlign="center" wrap="wrap" hAlign="between">
          <VStack gap={1}>
            <HStack gap={2} vAlign="center" wrap="wrap">
              <Heading level={2}>{row.zoneName}</Heading>
              <LevelToken level={row.riskLevel} size="md" suffix={percent(row.density)} />
              <Token label={basis.label} color={basis.color} size="sm" />
            </HStack>
            <Text type="supporting">
              About {row.estimatedCount.toLocaleString("en-IN")} people now, of a comfortable capacity of {row.capacity.toLocaleString("en-IN")}
            </Text>
          </VStack>
        </HStack>

        <PageSection title="Today, hour by hour" description={forecast ? `Peak around ${forecast.peak.time}: about ${forecast.peak.estimatedCount.toLocaleString("en-IN")} people.${forecast.holiday ? ` ${forecast.holiday}.` : ""}` : undefined}>
          {!forecast ? (
            <Spinner label="Loading forecast" />
          ) : (
            <RiskTimeline
              label={`Crowd by hour in ${row.zoneName}`}
              currentHour={hour}
              max={1.2}
              points={forecast.forecast.map((f) => ({ hour: f.hour, value: f.density, level: f.riskLevel }))}
            />
          )}
        </PageSection>

        <Grid columns={{ minWidth: 260, repeat: "fit" }} gap={6}>
          <VStack gap={3}>
            <Heading level={4}>Why</Heading>
            <DriverList drivers={row.drivers} max={6} dense />
            <BasisNote>{row.basisText}</BasisNote>
          </VStack>
          <VStack gap={4}>
            <VStack gap={3}>
              <Heading level={4}>Report what you see</Heading>
              <SegmentedControl label="Crowd level" value={level} onChange={setLevel} size="sm" layout="fill">
                {REPORT_LEVELS.map((l) => <SegmentedControlItem key={l.value} value={l.value} label={l.label} />)}
              </SegmentedControl>
              <Button label="Submit report" variant="primary" isLoading={sending} onClick={report} />
              <Text type="supporting">Reports from officers on the ground replace the model estimate for 90 minutes.</Text>
            </VStack>
            <Divider />
            <MetadataList columns={2}>
              <MetadataListItem label="Area">{row.areaHectares} ha</MetadataListItem>
              <MetadataListItem label="Capacity">{row.capacity.toLocaleString("en-IN")} people</MetadataListItem>
              <MetadataListItem label="Kind of area">{titleCase(row.zoneType)}</MetadataListItem>
              <MetadataListItem label="Confidence">{percent(row.confidence)}</MetadataListItem>
            </MetadataList>
            <Text type="supporting">Capacity is the zone&apos;s open public space at one person per square metre, the most people can comfortably move through.</Text>
          </VStack>
        </Grid>
      </VStack>
    </Card>
  )
}

interface EventRow extends Record<string, unknown> {
  id: string
  ev: CrowdEvent
}

function EventsTable({ events, canDelete, onDelete }: { events: CrowdEvent[]; canDelete: boolean; onDelete: (ev: CrowdEvent) => void }) {
  const data: EventRow[] = events.map((ev) => ({ id: ev.id, ev }))
  const columns: TableColumn<EventRow>[] = [
    { key: "name", header: "Event", width: proportional(2, { minWidth: 160 }), renderCell: ({ ev }) => <VStack gap={0}><Text type="label">{ev.name}</Text>{ev.notes && <Text type="supporting">{ev.notes}</Text>}</VStack> },
    { key: "zone", header: "Zone", width: proportional(1, { minWidth: 120 }), renderCell: ({ ev }) => ev.zoneName ?? "-" },
    { key: "when", header: "When", width: proportional(1, { minWidth: 200 }), renderCell: ({ ev }) => `${formatDateTime(ev.startTime)} to ${formatDateTime(ev.endTime)}` },
    { key: "people", header: "Expected", width: pixel(110), align: "end", renderCell: ({ ev }) => <Text type="body" hasTabularNumbers>{ev.expectedAttendance.toLocaleString("en-IN")}</Text> },
    ...(canDelete
      ? [{
          key: "actions",
          header: "",
          width: pixel(56),
          align: "end" as const,
          renderCell: ({ ev }: EventRow) => <IconButton label={`Delete ${ev.name}`} variant="ghost" size="sm" icon={<Icon icon={Trash2} size="sm" />} onClick={() => onDelete(ev)} />,
        }]
      : []),
  ]
  return <Table<EventRow> data={data} columns={columns} idKey="id" density="compact" verticalAlign="top" />
}

function EventDialog({ open, onOpenChange, zones, onCreated }: { open: boolean; onOpenChange: (o: boolean) => void; zones: Zone[]; onCreated: () => void }) {
  const [name, setName] = useState("")
  const [zoneId, setZoneId] = useState("")
  const [day, setDay] = useState<ISODateString | undefined>(undefined)
  const [start, setStart] = useState<ISOTimeString | undefined>(undefined)
  const [endDay, setEndDay] = useState<ISODateString | undefined>(undefined)
  const [end, setEnd] = useState<ISOTimeString | undefined>(undefined)
  const [people, setPeople] = useState<number | null>(null)
  const [notes, setNotes] = useState("")
  const [saving, setSaving] = useState(false)
  const [tried, setTried] = useState(false)

  useEffect(() => {
    if (!open) return
    setName("")
    setZoneId("")
    setDay(undefined)
    setStart(undefined)
    setEndDay(undefined)
    setEnd(undefined)
    setPeople(null)
    setNotes("")
    setTried(false)
  }, [open])

  const startIso = day && start ? `${day}T${start.slice(0, 5)}` : ""
  const endIso = (endDay ?? day) && end ? `${endDay ?? day}T${end.slice(0, 5)}` : ""
  const errors = useMemo(() => ({
    name: !name.trim() ? "Give the event a name." : "",
    zone: !zoneId ? "Choose the zone." : "",
    start: !startIso ? "Choose when it starts." : "",
    end: !endIso ? "Choose when it ends." : startIso && endIso <= startIso ? "It must end after it starts." : "",
    people: !people || people < 1 ? "Enter the expected attendance." : "",
  }), [name, zoneId, startIso, endIso, people])
  const err = (k: keyof typeof errors) => (tried && errors[k] ? { type: "error" as const, message: errors[k] } : undefined)

  const submit = async () => {
    setTried(true)
    if (Object.values(errors).some(Boolean)) return
    setSaving(true)
    try {
      await crowdEventsAPI.create({ name: name.trim(), zoneId, startTime: startIso, endTime: endIso, expectedAttendance: people!, notes: notes.trim() || undefined })
      toast.success("Event added. The crowd forecast now includes it.")
      onOpenChange(false)
      onCreated()
    } catch (e) {
      toast.error(errorMessage(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog isOpen={open} onOpenChange={onOpenChange} width={560} purpose="form">
      <DialogHeader title="Add a planned event" subtitle="Festivals, processions, rallies, matches: anything that brings a crowd." onOpenChange={onOpenChange} />
      <VStack gap={4}>
        <TextInput label="Name" placeholder="Ganesh visarjan procession" value={name} onChange={setName} status={err("name")} />
        <Selector label="Zone" value={zoneId} onChange={setZoneId} hasSearch placeholder="Choose a zone" options={zones.map((z) => ({ value: z.id, label: z.name }))} status={err("zone")} />
        <HStack gap={3} wrap="wrap">
          <DateInput label="Starts on" value={day} onChange={setDay} status={err("start")} />
          <TimeInput label="at" value={start} onChange={setStart} hourFormat="24h" />
        </HStack>
        <HStack gap={3} wrap="wrap">
          <DateInput label="Ends on" description="Leave empty if the same day" value={endDay} onChange={setEndDay} isOptional />
          <TimeInput label="at" value={end} onChange={setEnd} hourFormat="24h" status={err("end")} />
        </HStack>
        <NumberInput label="Expected attendance" value={people} onChange={setPeople} status={err("people")} />
        <TextArea label="Notes" value={notes} onChange={setNotes} rows={2} isOptional placeholder="Route, organiser contact, police arrangements" />
        <HStack gap={2} hAlign="end">
          <Button label="Cancel" variant="secondary" onClick={() => onOpenChange(false)} />
          <Button label="Add event" variant="primary" isLoading={saving} onClick={submit} />
        </HStack>
      </VStack>
    </Dialog>
  )
}
