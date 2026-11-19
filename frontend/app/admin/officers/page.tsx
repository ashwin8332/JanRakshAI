"use client"

import React, { useMemo, useState } from "react"
import { KeyRound, RefreshCw, Search, ShieldCheck, Trash2, UserCheck, UserPlus, Users, UserX } from "lucide-react"
import { VStack, HStack } from "@astryxdesign/core/Stack"
import { Grid } from "@astryxdesign/core/Grid"
import { Card } from "@astryxdesign/core/Card"
import { Text } from "@astryxdesign/core/Text"
import { Button } from "@astryxdesign/core/Button"
import { Icon } from "@astryxdesign/core/Icon"
import { Avatar } from "@astryxdesign/core/Avatar"
import { Token } from "@astryxdesign/core/Token"
import { Table, proportional, pixel, type TableColumn } from "@astryxdesign/core/Table"
import { TextInput } from "@astryxdesign/core/TextInput"
import { Selector } from "@astryxdesign/core/Selector"
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl"
import { MoreMenu } from "@astryxdesign/core/MoreMenu"
import { Dialog, DialogHeader } from "@astryxdesign/core/Dialog"
import { AlertDialog } from "@astryxdesign/core/AlertDialog"
import { Banner } from "@astryxdesign/core/Banner"
import { CardsSkeleton, EmptyState, ErrorState, ListSkeleton, Page, StatCard, StatusToken } from "@/components/page-states"
import { errorMessage, officersAPI } from "@/lib/api"
import { useSession } from "@/lib/auth"
import { timeAgo } from "@/lib/format"
import { toast } from "@/lib/notify"
import { useApi } from "@/lib/use-api"
import type { PoliceOfficer } from "@/app/api/index"

type Officer = PoliceOfficer & { hasPassword?: boolean; lastLoginAt?: string | null }

const EMPTY = { name: "", email: "", rank: "", badge: "", phone: "", role: "OFFICER" as "OFFICER" | "ADMIN", password: "" }
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

export default function OfficersManagement() {
  const session = useSession()
  const { data, error, loading, reload } = useApi<Officer[]>(() => officersAPI.getAll(), [])
  const [search, setSearch] = useState("")
  const [status, setStatus] = useState("ALL")
  const [adding, setAdding] = useState(false)
  const [pwTarget, setPwTarget] = useState<Officer | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Officer | null>(null)

  const officers = data ?? []
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return officers.filter(
      (o) => (status === "ALL" || o.status === status) && (!q || [o.name, o.email, o.badge, o.rank].some((v) => v?.toLowerCase().includes(q))),
    )
  }, [officers, search, status])

  const stats = {
    total: officers.length,
    active: officers.filter((o) => o.status === "ACTIVE").length,
    invited: officers.filter((o) => o.status === "INVITED").length,
    suspended: officers.filter((o) => o.status === "SUSPENDED").length,
    admins: officers.filter((o) => o.role === "ADMIN").length,
  }

  const update = async (o: Officer, patch: Record<string, unknown>, message: string) => {
    try {
      await officersAPI.update(o.id, patch)
      toast.success(message)
      reload()
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  const remove = async () => {
    if (!deleteTarget) return
    try {
      await officersAPI.delete(deleteTarget.id)
      toast.success("Officer removed")
      reload()
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setDeleteTarget(null)
    }
  }

  interface Row extends Record<string, unknown> {
    id: string
    o: Officer
  }
  const columns: TableColumn<Row>[] = [
    {
      key: "who",
      header: "Officer",
      width: proportional(2, { minWidth: 220 }),
      renderCell: ({ o }) => (
        <HStack gap={3} vAlign="center">
          <Avatar name={o.name || o.email} size="md" />
          <VStack gap={0}>
            <HStack gap={1.5} vAlign="center">
              <Text type="label">{o.name || "Unnamed officer"}</Text>
              {o.id === session?.user.id && <Token label="You" size="sm" />}
            </HStack>
            <Text type="supporting" maxLines={1}>{o.email}</Text>
          </VStack>
        </HStack>
      ),
    },
    { key: "rank", header: "Rank and badge", width: proportional(1, { minWidth: 150 }), renderCell: ({ o }) => [o.rank, o.badge && `Badge ${o.badge}`].filter(Boolean).join(" · ") || <Text type="supporting">Not set</Text> },
    { key: "role", header: "Role", width: pixel(130), renderCell: ({ o }) => (o.role === "ADMIN" ? <Token label="Administrator" color="blue" size="sm" icon={<Icon icon={ShieldCheck} size="xsm" />} /> : <Token label="Officer" size="sm" />) },
    { key: "status", header: "Status", width: pixel(110), renderCell: ({ o }) => <StatusToken status={o.status} /> },
    { key: "login", header: "Last sign-in", width: pixel(140), renderCell: ({ o }) => <Text type="supporting">{o.lastLoginAt ? timeAgo(o.lastLoginAt) : o.hasPassword ? "Never" : "No password set"}</Text> },
    {
      key: "actions",
      header: "",
      width: pixel(56),
      align: "end",
      renderCell: ({ o }) => {
        const isMe = o.id === session?.user.id
        return (
          <MoreMenu
            label={`Actions for ${o.name || o.email}`}
            alignment="end"
            items={[
              { id: "pw", label: o.hasPassword ? "Reset password" : "Set password", icon: KeyRound, onClick: () => setPwTarget(o) },
              ...(isMe
                ? []
                : [
                    o.status !== "ACTIVE"
                      ? { id: "act", label: "Activate", icon: UserCheck, onClick: () => update(o, { status: "ACTIVE" }, "Officer activated") }
                      : { id: "sus", label: "Suspend", icon: UserX, onClick: () => update(o, { status: "SUSPENDED" }, "Officer suspended") },
                    {
                      id: "role",
                      label: o.role === "ADMIN" ? "Make officer" : "Make administrator",
                      icon: ShieldCheck,
                      onClick: () => update(o, { role: o.role === "ADMIN" ? "OFFICER" : "ADMIN" }, o.role === "ADMIN" ? "Admin rights removed" : "Promoted to administrator"),
                    },
                    { type: "divider" as const },
                    { id: "del", label: "Remove", icon: Trash2, variant: "destructive" as const, onClick: () => setDeleteTarget(o) },
                  ]),
            ]}
          />
        )
      },
    },
  ]

  return (
    <Page
      title="Officers"
      description="Add officers, manage access and reset passwords."
      actions={
        <>
          <Button label="Refresh" variant="secondary" size="sm" icon={<Icon icon={RefreshCw} size="sm" />} isLoading={loading && !!data} onClick={reload} />
          <Button label="Add officer" variant="primary" size="sm" icon={<Icon icon={UserPlus} size="sm" />} onClick={() => setAdding(true)} />
        </>
      }
    >
      {error && !data ? (
        <ErrorState message={error} onRetry={reload} />
      ) : !data ? (
        <>
          <CardsSkeleton count={4} />
          <ListSkeleton rows={5} />
        </>
      ) : (
        <>
          <Grid columns={{ minWidth: 150, repeat: "fit" }} gap={4}>
            <StatCard label="Total" value={stats.total} hint={`${stats.admins} administrator${stats.admins === 1 ? "" : "s"}`} icon={Users} />
            <StatCard label="Active" value={stats.active} tone="green" />
            <StatCard label="Invited" value={stats.invited} hint="Need a password to sign in" tone={stats.invited ? "yellow" : "default"} />
            <StatCard label="Suspended" value={stats.suspended} tone={stats.suspended ? "red" : "default"} />
          </Grid>

          <HStack gap={3} wrap="wrap" vAlign="center">
            <TextInput label="Search officers" isLabelHidden placeholder="Search by name, email, rank or badge" value={search} onChange={setSearch} startIcon={Search} hasClear width={340} />
            <SegmentedControl label="Filter by status" value={status} onChange={setStatus} size="sm">
              <SegmentedControlItem value="ALL" label="All" />
              <SegmentedControlItem value="ACTIVE" label="Active" />
              <SegmentedControlItem value="INVITED" label="Invited" />
              <SegmentedControlItem value="SUSPENDED" label="Suspended" />
            </SegmentedControl>
          </HStack>

          {filtered.length === 0 ? (
            <EmptyState icon={Users} title={officers.length ? "No officers match" : "No officers yet"} description={officers.length ? "Clear the search or filter." : "Add your first officer."} />
          ) : (
            <Card padding={0}>
              <Table<Row> data={filtered.map((o) => ({ id: o.id, o }))} columns={columns} idKey="id" hasHover />
            </Card>
          )}
        </>
      )}

      <AddOfficerDialog open={adding} onOpenChange={setAdding} onAdded={reload} />
      <PasswordDialog target={pwTarget} onClose={() => setPwTarget(null)} onSave={(o, pw) => update(o, { password: pw }, `Password set for ${o.name || o.email}`).then(() => setPwTarget(null))} />
      <AlertDialog
        isOpen={!!deleteTarget}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title={`Remove ${deleteTarget?.name || deleteTarget?.email || "this officer"}?`}
        description="They lose access immediately. Their past FIRs and patrol records are kept."
        actionLabel="Remove"
        actionVariant="destructive"
        onAction={remove}
      />
    </Page>
  )
}

function AddOfficerDialog({ open, onOpenChange, onAdded }: { open: boolean; onOpenChange: (o: boolean) => void; onAdded: () => void }) {
  const [form, setForm] = useState(EMPTY)
  const [tried, setTried] = useState(false)
  const [saving, setSaving] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)

  React.useEffect(() => {
    if (open) {
      setForm(EMPTY)
      setTried(false)
      setServerError(null)
    }
  }, [open])

  const set = (k: keyof typeof EMPTY) => (v: string) => setForm((f) => ({ ...f, [k]: v }))
  const errors = {
    name: !form.name.trim() ? "Enter the officer's name." : "",
    email: !EMAIL_RE.test(form.email.trim()) ? "Enter a valid email." : "",
    password: form.password && form.password.length < 8 ? "At least 8 characters." : "",
  }
  const err = (k: keyof typeof errors) => (tried && errors[k] ? { type: "error" as const, message: errors[k] } : undefined)

  const submit = async () => {
    setTried(true)
    if (Object.values(errors).some(Boolean)) return
    setSaving(true)
    setServerError(null)
    try {
      await officersAPI.invite({
        email: form.email.trim(),
        name: form.name.trim(),
        rank: form.rank.trim() || undefined,
        badge: form.badge.trim() || undefined,
        phone: form.phone.trim() || undefined,
        role: form.role,
        password: form.password || undefined,
      })
      toast.success(form.password ? "Officer added. They can sign in now." : "Officer added as invited. Set a password to activate them.")
      onOpenChange(false)
      onAdded()
    } catch (e) {
      setServerError(errorMessage(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog isOpen={open} onOpenChange={onOpenChange} width={560} purpose="form">
      <DialogHeader title="Add officer" subtitle="Set an initial password so they can sign in now, or leave it empty and set it later." onOpenChange={onOpenChange} />
      <VStack gap={4}>
        {serverError && <Banner status="error" title={serverError} collapsible={false} />}
        <TextInput label="Full name" value={form.name} onChange={set("name")} status={err("name")} autoComplete="off" />
        <TextInput label="Email" type="email" value={form.email} onChange={set("email")} status={err("email")} autoComplete="off" />
        <Grid columns={{ minWidth: 200, repeat: "fit" }} gap={4}>
          <TextInput label="Rank" value={form.rank} onChange={set("rank")} placeholder="Sub-Inspector" isOptional />
          <TextInput label="Badge number" value={form.badge} onChange={set("badge")} isOptional />
          <TextInput label="Phone" type="tel" value={form.phone} onChange={set("phone")} isOptional />
          <Selector label="Role" value={form.role} onChange={(v) => setForm((f) => ({ ...f, role: v as "OFFICER" | "ADMIN" }))} options={[{ value: "OFFICER", label: "Officer (patrol app)" }, { value: "ADMIN", label: "Administrator (command centre)" }]} />
        </Grid>
        <TextInput label="Initial password" type="password" value={form.password} onChange={set("password")} isOptional status={err("password")} autoComplete="new-password" description="At least 8 characters." />
        <HStack gap={2} hAlign="end">
          <Button label="Cancel" variant="secondary" onClick={() => onOpenChange(false)} />
          <Button label="Add officer" variant="primary" isLoading={saving} onClick={submit} />
        </HStack>
      </VStack>
    </Dialog>
  )
}

function PasswordDialog({ target, onClose, onSave }: { target: Officer | null; onClose: () => void; onSave: (o: Officer, pw: string) => Promise<void> }) {
  const [pw, setPw] = useState("")
  const [tried, setTried] = useState(false)
  const [saving, setSaving] = useState(false)
  React.useEffect(() => {
    setPw("")
    setTried(false)
  }, [target])
  const invalid = pw.length < 8
  return (
    <Dialog isOpen={!!target} onOpenChange={(o) => !o && onClose()} width={440} purpose="form">
      <DialogHeader title={target?.hasPassword ? "Reset password" : "Set password"} subtitle={`For ${target?.name || target?.email || ""}. Their other sessions are signed out.`} onOpenChange={(o) => !o && onClose()} />
      <VStack gap={4}>
        <TextInput label="New password" type="password" value={pw} onChange={setPw} autoComplete="new-password" status={tried && invalid ? { type: "error", message: "At least 8 characters." } : undefined} />
        <HStack gap={2} hAlign="end">
          <Button label="Cancel" variant="secondary" onClick={onClose} />
          <Button
            label="Save password"
            variant="primary"
            isLoading={saving}
            onClick={async () => {
              setTried(true)
              if (invalid || !target) return
              setSaving(true)
              await onSave(target, pw)
              setSaving(false)
            }}
          />
        </HStack>
      </VStack>
    </Dialog>
  )
}
