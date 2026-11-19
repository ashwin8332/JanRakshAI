"use client"

import React, { useCallback, useEffect, useState } from "react"
import { Bell, CheckCheck, MessageSquareWarning, RefreshCw } from "lucide-react"
import { VStack, HStack } from "@astryxdesign/core/Stack"
import { Grid } from "@astryxdesign/core/Grid"
import { Card } from "@astryxdesign/core/Card"
import { Text } from "@astryxdesign/core/Text"
import { Button } from "@astryxdesign/core/Button"
import { Icon } from "@astryxdesign/core/Icon"
import { TabList, Tab } from "@astryxdesign/core/TabList"
import { Table, proportional, pixel, type TableColumn } from "@astryxdesign/core/Table"
import { Selector } from "@astryxdesign/core/Selector"
import { TextArea } from "@astryxdesign/core/TextArea"
import { MoreMenu } from "@astryxdesign/core/MoreMenu"
import { Dialog, DialogHeader } from "@astryxdesign/core/Dialog"
import { List, ListItem } from "@astryxdesign/core/List"
import { Token } from "@astryxdesign/core/Token"
import { CardsSkeleton, EmptyState, ErrorState, ListSkeleton, Page, StatCard, StatusToken } from "@/components/page-states"
import { alertsAPI, complaintsAPI, errorMessage, officersAPI, zonesAPI } from "@/lib/api"
import { timeAgo, titleCase } from "@/lib/format"
import { toast } from "@/lib/notify"
import type { Alert, Complaint, PoliceOfficer, Zone } from "@/app/api/index"

type ActionKind = "resolve" | "escalate" | "zone"
const PRIORITY_COLOR: Record<string, "red" | "orange" | "yellow" | "gray"> = { CRITICAL: "red", HIGH: "orange", MEDIUM: "yellow", LOW: "gray" }

export default function ComplaintsAlerts() {
  const [tab, setTab] = useState<"complaints" | "alerts">("complaints")
  const [statusFilter, setStatusFilter] = useState("all")
  const [priorityFilter, setPriorityFilter] = useState("all")
  const [complaints, setComplaints] = useState<Complaint[]>([])
  const [alerts, setAlerts] = useState<Alert[]>([])
  const [officers, setOfficers] = useState<PoliceOfficer[]>([])
  const [zones, setZones] = useState<Zone[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [action, setAction] = useState<{ kind: ActionKind; complaint: Complaint } | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [c, a] = await Promise.all([
        complaintsAPI.getAll({ status: statusFilter !== "all" ? statusFilter : undefined, priority: priorityFilter !== "all" ? priorityFilter : undefined }),
        alertsAPI.getAll({ limit: 50 }),
      ])
      setComplaints(Array.isArray(c) ? c : [])
      setAlerts(Array.isArray(a) ? a : [])
    } catch (err) {
      setError(errorMessage(err, "Could not load complaints."))
    } finally {
      setLoading(false)
    }
  }, [statusFilter, priorityFilter])

  useEffect(() => {
    load()
  }, [load])
  useEffect(() => {
    officersAPI.getAvailable().then(setOfficers).catch(() => setOfficers([]))
    zonesAPI.getAll().then(setZones).catch(() => setZones([]))
  }, [])

  const acknowledge = async (id: string) => {
    try {
      await alertsAPI.acknowledge(id)
      load()
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }
  const acknowledgeAll = async () => {
    try {
      const res = await alertsAPI.acknowledgeAll()
      toast.success(`${res?.acknowledged ?? 0} alert(s) acknowledged`)
      load()
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  const open = complaints.filter((c) => c.status === "OPEN").length
  const investigating = complaints.filter((c) => c.status === "INVESTIGATING").length
  const highOpen = complaints.filter((c) => c.priority === "HIGH" && (c.status === "OPEN" || c.status === "INVESTIGATING")).length
  const unack = alerts.filter((a) => !a.acknowledged).length

  interface Row extends Record<string, unknown> {
    id: string
    c: Complaint
  }
  const columns: TableColumn<Row>[] = [
    { key: "num", header: "Complaint", width: proportional(1, { minWidth: 130 }), renderCell: ({ c }) => <VStack gap={0}><Text type="label">{c.complaintNumber}</Text><Text type="supporting">{timeAgo(c.createdAt)}</Text></VStack> },
    { key: "type", header: "Type and details", width: proportional(2, { minWidth: 220 }), renderCell: ({ c }) => <VStack gap={0}><Text type="body">{c.type}</Text><Text type="supporting" maxLines={2}>{c.description}</Text></VStack> },
    { key: "where", header: "Location", width: proportional(1, { minWidth: 140 }), renderCell: ({ c }) => <VStack gap={0}><Text type="body">{c.location}</Text><Text type="supporting">{c.zone?.name ?? "No zone linked"}</Text></VStack> },
    { key: "who", header: "Reporter", width: proportional(1, { minWidth: 120 }), renderCell: ({ c }) => (c.isAnonymous ? <Text type="supporting">Anonymous</Text> : c.reporterName ?? "-") },
    { key: "priority", header: "Priority", width: pixel(100), renderCell: ({ c }) => <Token label={titleCase(c.priority)} color={PRIORITY_COLOR[c.priority] ?? "gray"} size="sm" /> },
    { key: "status", header: "Status", width: pixel(130), renderCell: ({ c }) => <StatusToken status={c.status} /> },
    {
      key: "actions",
      header: "",
      width: pixel(56),
      align: "end",
      renderCell: ({ c }) => (
        <MoreMenu
          label={`Actions for ${c.complaintNumber}`}
          alignment="end"
          items={[
            ...(c.status !== "RESOLVED" && c.status !== "CLOSED"
              ? [
                  { id: "resolve", label: "Resolve", onClick: () => setAction({ kind: "resolve", complaint: c }) },
                  { id: "escalate", label: "Escalate to officer", onClick: () => setAction({ kind: "escalate", complaint: c }) },
                ]
              : []),
            { id: "zone", label: c.zoneId ? "Change zone" : "Link to zone", onClick: () => setAction({ kind: "zone", complaint: c }) },
          ]}
        />
      ),
    },
  ]

  return (
    <Page
      title="Complaints and alerts"
      description="Citizen complaints to resolve or escalate, and alerts waiting for acknowledgement."
      actions={<Button label="Refresh" variant="secondary" size="sm" icon={<Icon icon={RefreshCw} size="sm" />} isLoading={loading && complaints.length > 0} onClick={load} />}
    >
      {error && !complaints.length ? (
        <ErrorState message={error} onRetry={load} />
      ) : loading && !complaints.length && !alerts.length ? (
        <CardsSkeleton count={4} />
      ) : (
        <Grid columns={{ minWidth: 150, repeat: "fit" }} gap={4}>
          <StatCard label="Open complaints" value={open} icon={MessageSquareWarning} tone={open ? "orange" : "green"} />
          <StatCard label="Under investigation" value={investigating} tone="purple" />
          <StatCard label="High priority open" value={highOpen} tone={highOpen ? "red" : "default"} />
          <StatCard label="Unacknowledged alerts" value={unack} icon={Bell} tone={unack ? "orange" : "default"} />
        </Grid>
      )}

      <TabList value={tab} onChange={(v) => setTab(v as "complaints" | "alerts")} hasDivider>
        <Tab value="complaints" label={`Complaints (${complaints.length})`} />
        <Tab value="alerts" label={`Alerts (${unack} open)`} />
      </TabList>

      {tab === "complaints" ? (
        <VStack gap={4}>
          <HStack gap={3} wrap="wrap">
            <Selector label="Status" isLabelHidden value={statusFilter} onChange={setStatusFilter} width={200}
              options={[{ value: "all", label: "All statuses" }, ...["OPEN", "INVESTIGATING", "RESOLVED", "CLOSED"].map((s) => ({ value: s, label: titleCase(s) }))]} />
            <Selector label="Priority" isLabelHidden value={priorityFilter} onChange={setPriorityFilter} width={200}
              options={[{ value: "all", label: "All priorities" }, ...["HIGH", "MEDIUM", "LOW"].map((s) => ({ value: s, label: titleCase(s) }))]} />
          </HStack>
          {loading && !complaints.length ? (
            <ListSkeleton rows={5} />
          ) : complaints.length === 0 ? (
            <EmptyState icon={MessageSquareWarning} title="No complaints" description="Nothing matches these filters." />
          ) : (
            <Card padding={0}>
              <Table<Row> data={complaints.map((c) => ({ id: c.id, c }))} columns={columns} idKey="id" hasHover verticalAlign="top" />
            </Card>
          )}
        </VStack>
      ) : (
        <VStack gap={4}>
          <HStack hAlign="end">
            <Button label="Acknowledge all" variant="secondary" size="sm" icon={<Icon icon={CheckCheck} size="sm" />} isDisabled={!unack} onClick={acknowledgeAll} />
          </HStack>
          {alerts.length === 0 ? (
            <EmptyState icon={Bell} title="No alerts" description="Emergency, patrol and system alerts appear here." />
          ) : (
            <Card>
              <List hasDividers edge="flush">
                {alerts.map((a) => (
                  <ListItem
                    key={a.id}
                    align="first-line"
                    label={<Text type="body">{a.message}</Text>}
                    description={`${titleCase(a.type)} · ${a.zone?.name ? `${a.zone.name} · ` : ""}${timeAgo(a.createdAt)}${a.acknowledged ? " · acknowledged" : ""}`}
                    endContent={
                      <HStack gap={2} vAlign="center">
                        <Token label={titleCase(a.priority)} color={PRIORITY_COLOR[a.priority] ?? "gray"} size="sm" />
                        {!a.acknowledged && <Button label="Acknowledge" variant="secondary" size="sm" onClick={() => acknowledge(a.id)} />}
                      </HStack>
                    }
                  />
                ))}
              </List>
            </Card>
          )}
        </VStack>
      )}

      {action && <ActionDialog action={action} officers={officers} zones={zones} onClose={() => setAction(null)} onDone={() => { setAction(null); load() }} />}
    </Page>
  )
}

function ActionDialog({
  action,
  officers,
  zones,
  onClose,
  onDone,
}: {
  action: { kind: ActionKind; complaint: Complaint }
  officers: PoliceOfficer[]
  zones: Zone[]
  onClose: () => void
  onDone: () => void
}) {
  const [value, setValue] = useState(action.kind === "zone" ? action.complaint.zoneId ?? "" : "")
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)
  const { kind, complaint } = action
  const missing = !value.trim()
  const msg = kind === "resolve" ? "Add resolution notes." : kind === "escalate" ? "Choose an officer." : "Choose a zone."

  const run = async () => {
    setTried(true)
    if (missing) return
    setBusy(true)
    try {
      if (kind === "resolve") await complaintsAPI.resolve(complaint.id, value.trim())
      if (kind === "escalate") await complaintsAPI.escalate(complaint.id, value)
      if (kind === "zone") await complaintsAPI.update(complaint.id, { zoneId: value })
      toast.success(kind === "resolve" ? "Complaint resolved" : kind === "escalate" ? "Complaint escalated" : "Complaint linked to zone")
      onDone()
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const status = tried && missing ? { type: "error" as const, message: msg } : undefined
  return (
    <Dialog isOpen onOpenChange={(o) => !o && onClose()} width={500} purpose="form">
      <DialogHeader
        title={kind === "resolve" ? "Resolve complaint" : kind === "escalate" ? "Escalate complaint" : "Link to zone"}
        subtitle={`${complaint.complaintNumber} · ${complaint.type} · ${complaint.location}`}
        onOpenChange={(o) => !o && onClose()}
      />
      <VStack gap={4}>
        {kind === "resolve" && <TextArea label="Resolution notes" value={value} onChange={setValue} rows={4} placeholder="What was done" status={status} />}
        {kind === "escalate" && (
          <Selector label="Officer" value={value} onChange={setValue} hasSearch placeholder="Choose an officer" status={status}
            options={officers.map((o) => ({ value: o.id, label: o.name || o.email }))} emptyText="No officers available" />
        )}
        {kind === "zone" && (
          <Selector label="Zone" value={value} onChange={setValue} hasSearch placeholder="Choose a zone" status={status} options={zones.map((z) => ({ value: z.id, label: z.name }))} />
        )}
        <HStack gap={2} hAlign="end">
          <Button label="Cancel" variant="secondary" onClick={onClose} />
          <Button label="Save" variant="primary" isLoading={busy} onClick={run} />
        </HStack>
      </VStack>
    </Dialog>
  )
}
