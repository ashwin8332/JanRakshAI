"use client"

import React, { useMemo, useState } from "react"
import { toast } from "sonner"
import { KeyRound, Loader2, MoreVertical, Plus, RefreshCw, Search, ShieldCheck, Trash2, UserCheck, UserX, Users } from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { EmptyState, ErrorState, ListSkeleton, PageHeader, StatCard } from "@/components/page-states"
import { errorMessage, officersAPI } from "@/lib/api"
import { initials, useSession } from "@/lib/auth"
import { timeAgo, titleCase } from "@/lib/format"
import { useApi } from "@/lib/use-api"
import type { PoliceOfficer } from "@/app/api/index"

type Officer = PoliceOfficer & { hasPassword?: boolean; lastLoginAt?: string | null }

const EMPTY = { name: "", email: "", rank: "", badge: "", phone: "", role: "OFFICER" as "OFFICER" | "ADMIN", password: "" }

const statusStyle: Record<string, string> = {
  ACTIVE: "border-emerald-500/40 text-emerald-600 dark:text-emerald-400",
  INVITED: "border-amber-500/40 text-amber-600 dark:text-amber-400",
  SUSPENDED: "border-destructive/40 text-destructive",
  INACTIVE: "border-border text-muted-foreground",
}

export default function OfficersManagement() {
  const session = useSession()
  const { data, error, loading, reload } = useApi<Officer[]>(() => officersAPI.getAll(), [])
  const [search, setSearch] = useState("")
  const [status, setStatus] = useState("ALL")
  const [addOpen, setAddOpen] = useState(false)
  const [form, setForm] = useState(EMPTY)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [pwTarget, setPwTarget] = useState<Officer | null>(null)
  const [newPassword, setNewPassword] = useState("")
  const [deleteTarget, setDeleteTarget] = useState<Officer | null>(null)

  const officers = data ?? []
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return officers.filter(
      (o) =>
        (status === "ALL" || o.status === status) &&
        (!q || [o.name, o.email, o.badge, o.rank].some((v) => v?.toLowerCase().includes(q))),
    )
  }, [officers, search, status])

  const stats = {
    total: officers.length,
    active: officers.filter((o) => o.status === "ACTIVE").length,
    invited: officers.filter((o) => o.status === "INVITED").length,
    suspended: officers.filter((o) => o.status === "SUSPENDED").length,
  }

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault()
    if (form.password && form.password.length < 8) {
      setFormError("Password must be at least 8 characters.")
      return
    }
    setSaving(true)
    setFormError(null)
    try {
      await officersAPI.invite({
        email: form.email.trim(),
        name: form.name.trim() || undefined,
        rank: form.rank.trim() || undefined,
        badge: form.badge.trim() || undefined,
        phone: form.phone.trim() || undefined,
        role: form.role,
        password: form.password || undefined,
      })
      toast.success(form.password ? "Officer added – they can sign in now" : "Officer added as invited – set a password to activate")
      setAddOpen(false)
      setForm(EMPTY)
      reload()
    } catch (err) {
      setFormError(errorMessage(err))
    } finally {
      setSaving(false)
    }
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

  const setPassword = async () => {
    if (!pwTarget) return
    if (newPassword.length < 8) {
      toast.error("Password must be at least 8 characters.")
      return
    }
    await update(pwTarget, { password: newPassword }, `Password set for ${pwTarget.name || pwTarget.email}`)
    setPwTarget(null)
    setNewPassword("")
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

  return (
    <div className="space-y-6 p-4 lg:p-6">
      <PageHeader
        title="Officers"
        description="Add officers, manage access and reset passwords"
        actions={
          <>
            <Button variant="outline" onClick={reload} disabled={loading}>
              <RefreshCw className={`mr-2 h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Refresh
            </Button>
            <Button onClick={() => { setForm(EMPTY); setFormError(null); setAddOpen(true) }}>
              <Plus className="mr-2 h-4 w-4" /> Add officer
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="Total" value={stats.total} icon={<Users className="h-5 w-5" />} tone="primary" loading={!data} />
        <StatCard label="Active" value={stats.active} icon={<UserCheck className="h-5 w-5" />} tone="success" loading={!data} />
        <StatCard label="Invited" value={stats.invited} icon={<KeyRound className="h-5 w-5" />} tone="warning" loading={!data} />
        <StatCard label="Suspended" value={stats.suspended} icon={<UserX className="h-5 w-5" />} tone="danger" loading={!data} />
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search by name, email, badge or rank"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
            aria-label="Search officers"
          />
        </div>
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="sm:w-44" aria-label="Filter by status"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All statuses</SelectItem>
            <SelectItem value="ACTIVE">Active</SelectItem>
            <SelectItem value="INVITED">Invited</SelectItem>
            <SelectItem value="SUSPENDED">Suspended</SelectItem>
            <SelectItem value="INACTIVE">Inactive</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {error && !data ? (
        <ErrorState message={error} onRetry={reload} />
      ) : !data ? (
        <ListSkeleton rows={4} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Users}
          title={officers.length ? "No officers match your filters" : "No officers yet"}
          description={officers.length ? "Try a different search or status." : "Add your first officer to get started."}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((o) => {
            const isMe = o.id === session?.user.id
            return (
              <Card key={o.id}>
                <CardContent className="flex items-start gap-3 p-4">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/15 text-sm font-bold text-primary">
                    {initials(o)}
                  </span>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-2">
                      <p className="truncate font-semibold text-foreground">{o.name || "Unnamed officer"}</p>
                      {o.role === "ADMIN" && <ShieldCheck className="h-4 w-4 shrink-0 text-primary" aria-label="Administrator" />}
                      {isMe && <Badge variant="secondary" className="text-[10px]">You</Badge>}
                    </div>
                    <p className="truncate text-xs text-muted-foreground">{o.email}</p>
                    <p className="text-xs text-muted-foreground">
                      {[o.rank, o.badge && `Badge ${o.badge}`].filter(Boolean).join(" · ") || "No rank set"}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <Badge variant="outline" className={statusStyle[o.status] ?? ""}>{titleCase(o.status)}</Badge>
                      <span className="text-[11px] text-muted-foreground">
                        {o.lastLoginAt ? `Last sign-in ${timeAgo(o.lastLoginAt)}` : o.hasPassword ? "Never signed in" : "No password set"}
                      </span>
                    </div>
                  </div>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon" aria-label={`Actions for ${o.name || o.email}`}>
                        <MoreVertical className="h-4 w-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onSelect={() => { setNewPassword(""); setPwTarget(o) }}>
                        <KeyRound className="mr-2 h-4 w-4" /> {o.hasPassword ? "Reset password" : "Set password"}
                      </DropdownMenuItem>
                      {!isMe && (
                        <>
                          {o.status !== "ACTIVE" ? (
                            <DropdownMenuItem onSelect={() => update(o, { status: "ACTIVE" }, "Officer activated")}>
                              <UserCheck className="mr-2 h-4 w-4" /> Activate
                            </DropdownMenuItem>
                          ) : (
                            <DropdownMenuItem onSelect={() => update(o, { status: "SUSPENDED" }, "Officer suspended")}>
                              <UserX className="mr-2 h-4 w-4" /> Suspend
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuItem
                            onSelect={() =>
                              update(o, { role: o.role === "ADMIN" ? "OFFICER" : "ADMIN" },
                                o.role === "ADMIN" ? "Admin rights removed" : "Promoted to administrator")
                            }
                          >
                            <ShieldCheck className="mr-2 h-4 w-4" /> {o.role === "ADMIN" ? "Make officer" : "Make admin"}
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={() => setDeleteTarget(o)}>
                            <Trash2 className="mr-2 h-4 w-4" /> Remove
                          </DropdownMenuItem>
                        </>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      {/* Add officer */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Add officer</DialogTitle>
            <DialogDescription>
              Set an initial password so they can sign in right away, or leave it empty and set it later.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleAdd} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="o-name">Full name</Label>
                <Input id="o-name" value={form.name} maxLength={120} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="o-email">Email</Label>
                <Input id="o-email" type="email" autoComplete="off" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="o-rank">Rank</Label>
                <Input id="o-rank" value={form.rank} maxLength={120} placeholder="e.g. Sub-Inspector" onChange={(e) => setForm({ ...form, rank: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="o-badge">Badge number</Label>
                <Input id="o-badge" value={form.badge} maxLength={120} onChange={(e) => setForm({ ...form, badge: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="o-phone">Phone</Label>
                <Input id="o-phone" type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="o-role">Role</Label>
                <Select value={form.role} onValueChange={(v) => setForm({ ...form, role: v as "OFFICER" | "ADMIN" })}>
                  <SelectTrigger id="o-role"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="OFFICER">Patrol officer</SelectItem>
                    <SelectItem value="ADMIN">Administrator</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="o-password">Initial password (optional)</Label>
                <Input id="o-password" type="password" autoComplete="new-password" minLength={8} value={form.password}
                  placeholder="At least 8 characters" onChange={(e) => setForm({ ...form, password: e.target.value })} />
              </div>
            </div>
            {formError && <p role="alert" className="text-sm text-destructive">{formError}</p>}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAddOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Add officer
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Set password */}
      <Dialog open={!!pwTarget} onOpenChange={(open) => !open && setPwTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{pwTarget?.hasPassword ? "Reset password" : "Set password"}</DialogTitle>
            <DialogDescription>
              For {pwTarget?.name || pwTarget?.email}. Existing sessions are signed out. Share the password securely.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="new-pw">New password</Label>
            <Input id="new-pw" type="password" autoComplete="new-password" value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)} placeholder="At least 8 characters" />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPwTarget(null)}>Cancel</Button>
            <Button onClick={setPassword} disabled={newPassword.length < 8}>Save password</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete confirmation */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove {deleteTarget?.name || deleteTarget?.email}?</AlertDialogTitle>
            <AlertDialogDescription>
              They lose access immediately. Their FIRs, complaints and patrols are kept but unassigned.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-white hover:bg-destructive/90" onClick={remove}>
              Remove officer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
