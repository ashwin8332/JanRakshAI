"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import { Download, ExternalLink, FileText, Plus, RefreshCw, Search, Upload } from "lucide-react"
import { VStack, HStack } from "@astryxdesign/core/Stack"
import { Grid } from "@astryxdesign/core/Grid"
import { Card } from "@astryxdesign/core/Card"
import { Heading, Text } from "@astryxdesign/core/Text"
import { Button } from "@astryxdesign/core/Button"
import { Icon } from "@astryxdesign/core/Icon"
import { Link } from "@astryxdesign/core/Link"
import { Table, proportional, pixel, type TableColumn } from "@astryxdesign/core/Table"
import { TextInput } from "@astryxdesign/core/TextInput"
import { TextArea } from "@astryxdesign/core/TextArea"
import { Selector } from "@astryxdesign/core/Selector"
import { DateInput } from "@astryxdesign/core/DateInput"
import { TimeInput, type ISOTimeString } from "@astryxdesign/core/TimeInput"
import type { ISODateString } from "@astryxdesign/core/Calendar"
import { FileInput } from "@astryxdesign/core/FileInput"
import { Dialog, DialogHeader } from "@astryxdesign/core/Dialog"
import { MetadataList, MetadataListItem } from "@astryxdesign/core/MetadataList"
import { MoreMenu } from "@astryxdesign/core/MoreMenu"
import { Banner } from "@astryxdesign/core/Banner"
import { Thumbnail } from "@astryxdesign/core/Thumbnail"
import { Lightbox } from "@astryxdesign/core/Lightbox"
import { List, ListItem } from "@astryxdesign/core/List"
import { CardsSkeleton, EmptyState, ErrorState, ListSkeleton, Page, StatCard, StatusToken } from "@/components/page-states"
import { errorMessage, firsAPI, officersAPI, zonesAPI } from "@/lib/api"
import { formatDate, titleCase } from "@/lib/format"
import { toast } from "@/lib/notify"

interface FIR {
  id: string
  firNumber: string
  status: string
  incidentType: string
  incidentDate: string
  incidentTime?: string
  location: string
  latitude?: number
  longitude?: number
  description: string
  complainantName: string
  complainantPhone?: string
  complainantEmail?: string
  accusedName?: string
  registeredById: string
  assignedToId?: string
  assignedTo?: { name?: string }
  zoneId?: string
  zone?: { name: string }
  evidence?: { name: string; image: string }[] | null
  investigationNotes?: string | null
  closureReason?: string | null
  createdAt: string
}

interface Officer {
  id: string
  name?: string
  email: string
  status?: string
}

interface ZoneLite {
  id: string
  name: string
}

const CRIME_TYPES = ["Theft", "Assault", "Robbery", "Vandalism", "Burglary", "Vehicle Theft", "Fraud", "Harassment", "Cybercrime", "Murder", "Kidnapping", "Other"]
const FIR_STATUSES = ["FILED", "UNDER_INVESTIGATION", "TRANSFERRED", "CLOSED"] as const
const CSV_COLUMNS = ["incidentType", "incidentDate", "incidentTime", "location", "description", "complainantName", "complainantPhone", "complainantEmail", "accusedName"]
const MAX_IMPORT_ROWS = 200

/** Minimal RFC 4180 CSV parser (quoted fields, escaped quotes, CRLF line endings). */
function parseCSV(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ""
  let quoted = false
  const src = text.replace(/^﻿/, "")
  for (let i = 0; i < src.length; i++) {
    const c = src[i]
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') { field += '"'; i++ }
      else if (c === '"') quoted = false
      else field += c
    } else if (c === '"') quoted = true
    else if (c === ",") { row.push(field); field = "" }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++
      row.push(field); field = ""
      if (row.some((v) => v.trim() !== "")) rows.push(row)
      row = []
    } else field += c
  }
  row.push(field)
  if (row.some((v) => v.trim() !== "")) rows.push(row)
  return rows
}

const osm = (f: FIR) => `https://www.openstreetmap.org/?mlat=${f.latitude}&mlon=${f.longitude}#map=17/${f.latitude}/${f.longitude}`

export default function FIRManagement() {
  const [firs, setFirs] = useState<FIR[]>([])
  const [zones, setZones] = useState<ZoneLite[]>([])
  const [officers, setOfficers] = useState<Officer[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState("")
  const [typeFilter, setTypeFilter] = useState("all")
  const [statusFilter, setStatusFilter] = useState("all")
  const [creating, setCreating] = useState(false)
  const [importing, setImporting] = useState(false)
  const [active, setActive] = useState<{ fir: FIR; mode: "details" | "assign" | "status" } | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [f, z, o] = await Promise.all([firsAPI.getAll(), zonesAPI.getAll(), officersAPI.getAll()])
      setFirs(f)
      setZones(z)
      setOfficers(o)
    } catch (err) {
      setError(errorMessage(err, "Could not load FIRs."))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return firs.filter(
      (f) =>
        (!q || [f.firNumber, f.location, f.complainantName, f.incidentType].some((v) => (v || "").toLowerCase().includes(q))) &&
        (typeFilter === "all" || f.incidentType === typeFilter) &&
        (statusFilter === "all" || f.status === statusFilter),
    )
  }, [firs, query, typeFilter, statusFilter])

  const count = (s: string) => firs.filter((f) => f.status === s).length
  const unassigned = firs.filter((f) => !f.assignedToId && f.status !== "CLOSED").length

  return (
    <Page
      title="FIRs"
      description="Register, assign and track First Information Reports."
      actions={
        <>
          <Button label="Refresh" variant="secondary" size="sm" icon={<Icon icon={RefreshCw} size="sm" />} isLoading={loading && firs.length > 0} onClick={load} />
          <Button label="Import CSV" variant="secondary" size="sm" icon={<Icon icon={Upload} size="sm" />} onClick={() => setImporting(true)} />
          <Button label="Register FIR" variant="primary" size="sm" icon={<Icon icon={Plus} size="sm" />} onClick={() => setCreating(true)} />
        </>
      }
    >
      {error && !firs.length ? (
        <ErrorState message={error} onRetry={load} />
      ) : loading && !firs.length ? (
        <>
          <CardsSkeleton count={4} />
          <ListSkeleton rows={6} />
        </>
      ) : (
        <>
          <Grid columns={{ minWidth: 150, repeat: "fit" }} gap={4}>
            <StatCard label="Total" value={firs.length} icon={FileText} />
            <StatCard label="Filed" value={count("FILED")} hint="Awaiting investigation" tone="blue" />
            <StatCard label="Under investigation" value={count("UNDER_INVESTIGATION")} tone="purple" />
            <StatCard label="Unassigned" value={unassigned} hint="Open FIRs without an officer" tone={unassigned ? "orange" : "green"} />
          </Grid>

          <HStack gap={3} wrap="wrap" vAlign="end">
            <TextInput label="Search FIRs" isLabelHidden placeholder="Search by number, place, person or type" value={query} onChange={setQuery} startIcon={Search} hasClear width={340} />
            <Selector label="Crime type" isLabelHidden value={typeFilter} onChange={setTypeFilter} options={[{ value: "all", label: "All types" }, ...CRIME_TYPES.map((t) => ({ value: t, label: t }))]} width={180} />
            <Selector
              label="Status"
              isLabelHidden
              value={statusFilter}
              onChange={setStatusFilter}
              options={[{ value: "all", label: "All statuses" }, { value: "DRAFT", label: "Draft" }, ...FIR_STATUSES.map((s) => ({ value: s, label: titleCase(s) }))]}
              width={200}
            />
            <Text type="supporting">{filtered.length} of {firs.length}</Text>
          </HStack>

          {filtered.length === 0 ? (
            <EmptyState icon={FileText} title={firs.length ? "No FIRs match" : "No FIRs yet"} description={firs.length ? "Clear the search or filters." : "Register one, import a CSV, or file from the patrol app."} />
          ) : (
            <Card padding={0}>
              <FIRTable firs={filtered} onOpen={(fir, mode) => setActive({ fir, mode })} />
            </Card>
          )}
        </>
      )}

      <CreateDialog open={creating} onOpenChange={setCreating} zones={zones} onCreated={load} />
      <ImportDialog open={importing} onOpenChange={setImporting} onImported={load} />
      {active && (
        <FIRDialog
          key={`${active.fir.id}-${active.mode}`}
          fir={active.fir}
          mode={active.mode}
          officers={officers}
          onMode={(mode) => setActive({ fir: active.fir, mode })}
          onClose={() => setActive(null)}
          onSaved={() => {
            setActive(null)
            load()
          }}
        />
      )}
    </Page>
  )
}

interface FIRRow extends Record<string, unknown> {
  id: string
  fir: FIR
}

function FIRTable({ firs, onOpen }: { firs: FIR[]; onOpen: (f: FIR, mode: "details" | "assign" | "status") => void }) {
  const data: FIRRow[] = firs.map((f) => ({ id: f.id, fir: f }))
  const columns: TableColumn<FIRRow>[] = [
    {
      key: "number",
      header: "FIR",
      width: proportional(1, { minWidth: 120 }),
      renderCell: ({ fir }) => <Link onClick={() => onOpen(fir, "details")} isStandalone>{fir.firNumber}</Link>,
    },
    { key: "type", header: "Type", width: proportional(1, { minWidth: 110 }), renderCell: ({ fir }) => fir.incidentType },
    { key: "when", header: "Date", width: pixel(130), renderCell: ({ fir }) => `${formatDate(fir.incidentDate)}${fir.incidentTime ? ` ${fir.incidentTime.slice(0, 5)}` : ""}` },
    { key: "where", header: "Location", width: proportional(2, { minWidth: 160 }), renderCell: ({ fir }) => <VStack gap={0}><Text type="body" maxLines={1}>{fir.location}</Text>{fir.zone && <Text type="supporting">{fir.zone.name}</Text>}</VStack> },
    { key: "who", header: "Complainant", width: proportional(1, { minWidth: 120 }), renderCell: ({ fir }) => fir.complainantName },
    { key: "officer", header: "Officer", width: proportional(1, { minWidth: 120 }), renderCell: ({ fir }) => fir.assignedTo?.name ?? <Text type="supporting">Unassigned</Text> },
    { key: "status", header: "Status", width: pixel(170), renderCell: ({ fir }) => <StatusToken status={fir.status} /> },
    {
      key: "actions",
      header: "",
      width: pixel(56),
      align: "end",
      renderCell: ({ fir }) => (
        <MoreMenu
          label={`Actions for ${fir.firNumber}`}
          alignment="end"
          items={[
            { id: "view", label: "View details", onClick: () => onOpen(fir, "details") },
            { id: "assign", label: fir.assignedToId ? "Reassign officer" : "Assign officer", onClick: () => onOpen(fir, "assign") },
            { id: "status", label: "Update status", onClick: () => onOpen(fir, "status") },
            ...(fir.latitude != null && fir.longitude != null ? [{ id: "map", label: "Open in OpenStreetMap", href: osm(fir), target: "_blank" as const }] : []),
          ]}
        />
      ),
    },
  ]
  return <Table<FIRRow> data={data} columns={columns} idKey="id" hasHover density="compact" />
}

function FIRDialog({
  fir,
  mode,
  officers,
  onMode,
  onClose,
  onSaved,
}: {
  fir: FIR
  mode: "details" | "assign" | "status"
  officers: Officer[]
  onMode: (m: "details" | "assign" | "status") => void
  onClose: () => void
  onSaved: () => void
}) {
  const [officer, setOfficer] = useState(fir.assignedToId ?? "")
  const [status, setStatus] = useState(fir.status === "DRAFT" ? "FILED" : fir.status)
  const [notes, setNotes] = useState(fir.investigationNotes ?? "")
  const [reason, setReason] = useState(fir.closureReason ?? "")
  const [busy, setBusy] = useState(false)
  const [tried, setTried] = useState(false)
  const [photo, setPhoto] = useState<number | null>(null)

  const save = async () => {
    setTried(true)
    if (mode === "assign" && !officer) return
    if (mode === "status" && status === "CLOSED" && !reason.trim()) return
    setBusy(true)
    try {
      if (mode === "assign") {
        await firsAPI.assign(fir.id, officer)
        const o = officers.find((x) => x.id === officer)
        toast.success(`${fir.firNumber} assigned to ${o?.name || o?.email || "officer"}`)
      } else {
        await firsAPI.update(fir.id, {
          status,
          investigationNotes: notes.trim() || undefined,
          closureReason: status === "CLOSED" ? reason.trim() : undefined,
        })
        toast.success(`${fir.firNumber} updated`)
      }
      onSaved()
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const title = mode === "assign" ? "Assign investigating officer" : mode === "status" ? "Update status" : `${fir.incidentType} at ${fir.location}`
  return (
    <Dialog isOpen onOpenChange={(o) => !o && onClose()} width={640} purpose={mode === "details" ? "info" : "form"}>
      <DialogHeader title={fir.firNumber} subtitle={title} onOpenChange={(o) => !o && onClose()} endContent={<StatusToken status={fir.status} />} />
      <VStack gap={4}>
        {mode === "details" && (
          <>
            <MetadataList columns={2}>
              <MetadataListItem label="Incident">{formatDate(fir.incidentDate)}{fir.incidentTime ? ` ${fir.incidentTime.slice(0, 5)}` : ""}</MetadataListItem>
              <MetadataListItem label="Zone">{fir.zone?.name ?? "Not linked"}</MetadataListItem>
              <MetadataListItem label="Complainant">{fir.complainantName}</MetadataListItem>
              <MetadataListItem label="Contact">{[fir.complainantPhone, fir.complainantEmail].filter(Boolean).join(" · ") || "Not given"}</MetadataListItem>
              <MetadataListItem label="Accused">{fir.accusedName || "Unknown"}</MetadataListItem>
              <MetadataListItem label="Investigating officer">{fir.assignedTo?.name ?? "Unassigned"}</MetadataListItem>
            </MetadataList>
            {fir.description && <VStack gap={1}><Text type="label">Description</Text><Text type="body">{fir.description}</Text></VStack>}
            {fir.investigationNotes && <VStack gap={1}><Text type="label">Investigation notes</Text><Text type="body">{fir.investigationNotes}</Text></VStack>}
            {fir.closureReason && <VStack gap={1}><Text type="label">Closure reason</Text><Text type="body">{fir.closureReason}</Text></VStack>}
            {!!fir.evidence?.length && (
              <VStack gap={2}>
                <Text type="label">Photo evidence</Text>
                <HStack gap={2} wrap="wrap">
                  {fir.evidence.map((e, i) => (
                    <Thumbnail key={i} src={e.image} alt={e.name || `Evidence ${i + 1}`} label={e.name || `Evidence ${i + 1}`} onClick={() => setPhoto(i)} />
                  ))}
                </HStack>
                <Lightbox
                  isOpen={photo !== null}
                  onOpenChange={(o) => !o && setPhoto(null)}
                  media={fir.evidence.map((e, i) => ({ type: "image" as const, src: e.image, alt: e.name || `Evidence ${i + 1}` }))}
                  index={photo ?? 0}
                  onIndexChange={setPhoto}
                  hasZoom
                />
              </VStack>
            )}
            {fir.latitude != null && fir.longitude != null && (
              <Link href={osm(fir)} target="_blank" isExternalLink>
                <HStack gap={1} vAlign="center"><Icon icon={ExternalLink} size="xsm" /> Open the location in OpenStreetMap</HStack>
              </Link>
            )}
            <HStack gap={2} hAlign="end">
              <Button label="Assign officer" variant="secondary" onClick={() => onMode("assign")} />
              <Button label="Update status" variant="primary" onClick={() => onMode("status")} />
            </HStack>
          </>
        )}

        {mode === "assign" && (
          <Selector
            label="Investigating officer"
            value={officer}
            onChange={setOfficer}
            hasSearch
            placeholder="Choose an officer"
            options={officers.filter((o) => (o.status ?? "ACTIVE") === "ACTIVE").map((o) => ({ value: o.id, label: o.name || o.email }))}
            status={tried && !officer ? { type: "error", message: "Choose an officer." } : undefined}
          />
        )}

        {mode === "status" && (
          <>
            <Selector label="Status" value={status} onChange={setStatus} options={FIR_STATUSES.map((s) => ({ value: s, label: titleCase(s) }))} />
            <TextArea label="Investigation notes" value={notes} onChange={setNotes} rows={4} maxLength={5000} isOptional placeholder="Progress, statements recorded, next steps" />
            {status === "CLOSED" && (
              <TextInput
                label="Closure reason"
                value={reason}
                onChange={setReason}
                placeholder="Charge sheet filed, accused arrested"
                status={tried && !reason.trim() ? { type: "error", message: "Give a reason for closing this FIR." } : undefined}
              />
            )}
          </>
        )}

        {mode !== "details" && (
          <HStack gap={2} hAlign="end">
            <Button label="Cancel" variant="secondary" onClick={onClose} />
            <Button label="Save" variant="primary" isLoading={busy} onClick={save} />
          </HStack>
        )}
      </VStack>
    </Dialog>
  )
}

const EMPTY = {
  incidentType: "",
  location: "",
  description: "",
  complainantName: "",
  complainantPhone: "",
  complainantEmail: "",
  accusedName: "",
  zoneId: "",
}

function CreateDialog({ open, onOpenChange, zones, onCreated }: { open: boolean; onOpenChange: (o: boolean) => void; zones: ZoneLite[]; onCreated: () => void }) {
  const [form, setForm] = useState(EMPTY)
  const [day, setDay] = useState<ISODateString | undefined>(undefined)
  const [time, setTime] = useState<ISOTimeString | undefined>(undefined)
  const [tried, setTried] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (open) {
      setForm(EMPTY)
      setDay(undefined)
      setTime(undefined)
      setTried(false)
    }
  }, [open])

  const set = (k: keyof typeof EMPTY) => (v: string) => setForm((f) => ({ ...f, [k]: v }))
  const errors = {
    incidentType: !form.incidentType ? "Choose the type of incident." : "",
    day: !day ? "Choose the date." : "",
    location: !form.location.trim() ? "Enter where it happened." : "",
    complainantName: !form.complainantName.trim() ? "Enter the complainant's name." : "",
    complainantEmail: form.complainantEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(form.complainantEmail) ? "Enter a valid email." : "",
  }
  const err = (k: keyof typeof errors) => (tried && errors[k] ? { type: "error" as const, message: errors[k] } : undefined)

  const submit = async () => {
    setTried(true)
    if (Object.values(errors).some(Boolean)) return
    setSaving(true)
    try {
      const fir = await firsAPI.create({
        incidentType: form.incidentType,
        incidentDate: day,
        incidentTime: time ? time.slice(0, 5) : undefined,
        location: form.location.trim(),
        description: form.description.trim() || undefined,
        complainantName: form.complainantName.trim(),
        complainantPhone: form.complainantPhone.trim() || undefined,
        complainantEmail: form.complainantEmail.trim() || undefined,
        accusedName: form.accusedName.trim() || undefined,
        zoneId: form.zoneId || undefined,
      })
      toast.success(`${fir.firNumber} registered`)
      onOpenChange(false)
      onCreated()
    } catch (e) {
      toast.error(errorMessage(e, "Could not register the FIR."))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog isOpen={open} onOpenChange={onOpenChange} width={640} purpose="form">
      <DialogHeader title="Register FIR" subtitle="Fields without (optional) are required." onOpenChange={onOpenChange} />
      <VStack gap={4}>
        <Grid columns={{ minWidth: 220, repeat: "fit" }} gap={4}>
          <Selector label="Incident type" value={form.incidentType} onChange={set("incidentType")} placeholder="Choose a type" options={CRIME_TYPES} status={err("incidentType")} />
          <Selector label="Zone" value={form.zoneId} onChange={set("zoneId")} hasSearch placeholder="Choose a zone" options={zones.map((z) => ({ value: z.id, label: z.name }))} isOptional />
          <DateInput label="Date" value={day} onChange={setDay} max={new Date().toISOString().slice(0, 10) as ISODateString} status={err("day")} />
          <TimeInput label="Time" value={time} onChange={setTime} hourFormat="24h" isOptional />
        </Grid>
        <TextInput label="Location" value={form.location} onChange={set("location")} placeholder="Street, landmark or address" status={err("location")} />
        <TextArea label="Description" value={form.description} onChange={set("description")} rows={3} isOptional placeholder="What happened" />
        <Grid columns={{ minWidth: 220, repeat: "fit" }} gap={4}>
          <TextInput label="Complainant name" value={form.complainantName} onChange={set("complainantName")} autoComplete="off" status={err("complainantName")} />
          <TextInput label="Complainant phone" type="tel" value={form.complainantPhone} onChange={set("complainantPhone")} isOptional />
          <TextInput label="Complainant email" type="email" value={form.complainantEmail} onChange={set("complainantEmail")} isOptional status={err("complainantEmail")} />
          <TextInput label="Accused" value={form.accusedName} onChange={set("accusedName")} isOptional placeholder="Name, if known" />
        </Grid>
        <HStack gap={2} hAlign="end">
          <Button label="Cancel" variant="secondary" onClick={() => onOpenChange(false)} />
          <Button label="Register FIR" variant="primary" isLoading={saving} onClick={submit} />
        </HStack>
      </VStack>
    </Dialog>
  )
}

function ImportDialog({ open, onOpenChange, onImported }: { open: boolean; onOpenChange: (o: boolean) => void; onImported: () => void }) {
  const [file, setFile] = useState<File | null>(null)
  const [running, setRunning] = useState(false)
  const [progress, setProgress] = useState(0)
  const [result, setResult] = useState<{ ok: number; failed: { row: number; error: string }[]; truncated: boolean } | null>(null)

  useEffect(() => {
    if (open) {
      setFile(null)
      setResult(null)
      setProgress(0)
    }
  }, [open])

  const template = () => {
    const lines = [CSV_COLUMNS.join(","), 'Theft,2026-11-01,18:30,"Station Road, Borivali West",Mobile phone snatched near the bus stop,Ravi Kumar,+91 98765 43210,ravi@example.com,']
    const url = URL.createObjectURL(new Blob([lines.join("\r\n")], { type: "text/csv;charset=utf-8" }))
    const a = document.createElement("a")
    a.href = url
    a.download = "fir-import-template.csv"
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 5000)
  }

  const run = async () => {
    if (!file) return
    let rows: string[][]
    try {
      rows = parseCSV(await file.text())
    } catch {
      return toast.error("Could not read this file.")
    }
    if (rows.length < 2) return toast.error("The file has no data rows.")
    const header = rows[0].map((h) => h.trim())
    const missing = ["incidentType", "incidentDate", "location", "complainantName"].filter((c) => !header.includes(c))
    if (missing.length) return toast.error(`Missing column(s): ${missing.join(", ")}. Download the template for the expected format.`)
    const data = rows.slice(1, MAX_IMPORT_ROWS + 1)
    setRunning(true)
    const failed: { row: number; error: string }[] = []
    let ok = 0
    for (let i = 0; i < data.length; i++) {
      const rec: Record<string, string> = {}
      header.forEach((h, j) => { rec[h] = (data[i][j] ?? "").trim() })
      try {
        await firsAPI.create({
          incidentType: rec.incidentType,
          incidentDate: rec.incidentDate,
          incidentTime: rec.incidentTime || undefined,
          location: rec.location,
          description: rec.description || undefined,
          complainantName: rec.complainantName,
          complainantPhone: rec.complainantPhone || undefined,
          complainantEmail: rec.complainantEmail || undefined,
          accusedName: rec.accusedName || undefined,
        })
        ok++
      } catch (err) {
        failed.push({ row: i + 2, error: errorMessage(err) })
      }
      setProgress(i + 1)
    }
    setRunning(false)
    setResult({ ok, failed, truncated: rows.length - 1 > MAX_IMPORT_ROWS })
    if (ok) {
      toast.success(`Imported ${ok} FIR${ok === 1 ? "" : "s"}`)
      onImported()
    }
  }

  return (
    <Dialog isOpen={open} onOpenChange={(o) => !running && onOpenChange(o)} width={560} purpose="form">
      <DialogHeader title="Import FIRs from CSV" subtitle={`Up to ${MAX_IMPORT_ROWS} rows. Required columns: incidentType, incidentDate (YYYY-MM-DD), location, complainantName.`} onOpenChange={(o) => !running && onOpenChange(o)} />
      <VStack gap={4}>
        {result ? (
          <>
            <Banner
              status={result.failed.length ? "warning" : "success"}
              title={`Imported ${result.ok} of ${result.ok + result.failed.length} rows`}
              description={result.truncated ? `Only the first ${MAX_IMPORT_ROWS} rows were processed.` : undefined}
              collapsible={false}
            />
            {result.failed.length > 0 && (
              <List density="compact" edge="flush" hasDividers>
                {result.failed.map((f) => <ListItem key={f.row} label={`Row ${f.row}`} description={f.error} />)}
              </List>
            )}
            <HStack gap={2} hAlign="end">
              <Button label="Import another file" variant="secondary" onClick={() => { setFile(null); setResult(null) }} />
              <Button label="Done" variant="primary" onClick={() => onOpenChange(false)} />
            </HStack>
          </>
        ) : (
          <>
            <FileInput label="CSV file" value={file} onChange={(f) => setFile(Array.isArray(f) ? f[0] ?? null : f)} accept=".csv,text/csv" mode="dropzone" maxSize={1_000_000} />
            <Button label="Download template" variant="ghost" size="sm" icon={<Icon icon={Download} size="sm" />} onClick={template} />
            {running && <Text type="supporting">Importing row {progress}</Text>}
            <HStack gap={2} hAlign="end">
              <Button label="Cancel" variant="secondary" isDisabled={running} onClick={() => onOpenChange(false)} />
              <Button label="Import" variant="primary" isLoading={running} isDisabled={!file} onClick={run} />
            </HStack>
          </>
        )}
      </VStack>
    </Dialog>
  )
}
