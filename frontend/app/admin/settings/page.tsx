"use client"

import React, { useEffect, useState } from "react"
import { useTheme } from "next-themes"
import { toast } from "sonner"
import { AlertTriangle, CheckCircle2, Download, KeyRound, Loader2, Monitor, Moon, Server, Sun, User } from "lucide-react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { PageHeader } from "@/components/page-states"
import { authAPI, errorMessage, predictionsAPI } from "@/lib/api"
import { saveSession, useSession } from "@/lib/auth"
import { timeAgo } from "@/lib/format"
import { useApi } from "@/lib/use-api"
import { cn } from "@/lib/utils"

type BeforeInstallPromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }

interface Health {
  status: string
  version: string
  database: string
  databaseReachable: boolean
  persistentStorage: boolean
}

async function loadStatus() {
  const [healthRes, model] = await Promise.all([
    fetch("/api/health").then(async (r) => (await r.json()) as Health),
    predictionsAPI.getStats(),
  ])
  return { health: healthRes, model }
}

export default function AdminSettings() {
  const session = useSession()
  const { theme, setTheme } = useTheme()
  const [mounted, setMounted] = useState(false)
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null)
  const [installed, setInstalled] = useState(false)
  const [pw, setPw] = useState({ current: "", next: "", confirm: "" })
  const [saving, setSaving] = useState(false)
  const status = useApi(loadStatus, [])

  useEffect(() => {
    setMounted(true)
    setInstalled(window.matchMedia("(display-mode: standalone)").matches)
    const onPrompt = (e: Event) => {
      e.preventDefault()
      setInstallEvent(e as BeforeInstallPromptEvent)
    }
    window.addEventListener("beforeinstallprompt", onPrompt)
    window.addEventListener("appinstalled", () => setInstalled(true))
    return () => window.removeEventListener("beforeinstallprompt", onPrompt)
  }, [])

  const user = session?.user
  const isDemo = user?.email.endsWith("@janrakshai.demo")

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault()
    if (pw.next.length < 8) return toast.error("New password must be at least 8 characters.")
    if (pw.next !== pw.confirm) return toast.error("New passwords do not match.")
    setSaving(true)
    try {
      const fresh = await authAPI.changePassword(pw.current, pw.next)
      saveSession(fresh)
      setPw({ current: "", next: "", confirm: "" })
      toast.success("Password changed. Other devices have been signed out.")
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  const install = async () => {
    if (!installEvent) return
    await installEvent.prompt()
    const choice = await installEvent.userChoice
    if (choice.outcome === "accepted") setInstalled(true)
    setInstallEvent(null)
  }

  const health = status.data?.health
  const model = status.data?.model

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-4 lg:p-6">
      <PageHeader title="Settings" description="Your account, appearance and system status" />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg"><User className="h-5 w-5 text-primary" /> Account</CardTitle>
          <CardDescription>Signed in as {user?.email ?? "…"}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-3">
          <div>
            <p className="text-xs text-muted-foreground">Name</p>
            <p className="font-medium text-foreground">{user?.name || "—"}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Rank / badge</p>
            <p className="font-medium text-foreground">{[user?.rank, user?.badge].filter(Boolean).join(" · ") || "—"}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Role</p>
            <Badge variant="outline">{user?.role === "ADMIN" ? "Administrator" : "Officer"}</Badge>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg"><KeyRound className="h-5 w-5 text-primary" /> Change password</CardTitle>
          <CardDescription>Changing your password signs you out on all other devices.</CardDescription>
        </CardHeader>
        <CardContent>
          {isDemo ? (
            <p className="text-sm text-muted-foreground">Demo account passwords can&apos;t be changed.</p>
          ) : (
            <form onSubmit={changePassword} className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-2">
                <Label htmlFor="pw-current">Current password</Label>
                <Input id="pw-current" type="password" autoComplete="current-password" value={pw.current}
                  onChange={(e) => setPw({ ...pw, current: e.target.value })} required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="pw-new">New password</Label>
                <Input id="pw-new" type="password" autoComplete="new-password" value={pw.next}
                  onChange={(e) => setPw({ ...pw, next: e.target.value })} required minLength={8} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="pw-confirm">Confirm new password</Label>
                <Input id="pw-confirm" type="password" autoComplete="new-password" value={pw.confirm}
                  onChange={(e) => setPw({ ...pw, confirm: e.target.value })} required minLength={8} />
              </div>
              <div className="sm:col-span-3">
                <Button type="submit" disabled={saving}>
                  {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Update password
                </Button>
              </div>
            </form>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Appearance</CardTitle>
          <CardDescription>Follow your device setting, or choose a theme.</CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-3 gap-3">
          {[
            { value: "system", label: "System", icon: Monitor },
            { value: "light", label: "Light", icon: Sun },
            { value: "dark", label: "Dark", icon: Moon },
          ].map((opt) => (
            <button
              key={opt.value}
              onClick={() => setTheme(opt.value)}
              aria-pressed={mounted && theme === opt.value}
              className={cn(
                "flex flex-col items-center gap-2 rounded-xl border p-4 text-sm transition-colors",
                mounted && theme === opt.value ? "border-primary bg-primary/10 text-primary" : "border-border hover:bg-secondary",
              )}
            >
              <opt.icon className="h-5 w-5" />
              {opt.label}
            </button>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg"><Download className="h-5 w-5 text-primary" /> Install app</CardTitle>
          <CardDescription>Use JanRakshAI like a native app on phones, tablets and desktops.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          {installed ? (
            <p className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400"><CheckCircle2 className="h-4 w-4" /> Installed on this device</p>
          ) : installEvent ? (
            <Button onClick={install}><Download className="mr-2 h-4 w-4" /> Install JanRakshAI</Button>
          ) : (
            <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
              <li><strong className="text-foreground">Android / Chrome / Edge:</strong> open the browser menu, then choose &quot;Install app&quot; or &quot;Add to Home screen&quot;.</li>
              <li><strong className="text-foreground">iPhone / iPad (Safari):</strong> tap the Share button, then &quot;Add to Home Screen&quot;.</li>
              <li><strong className="text-foreground">Desktop Chrome / Edge:</strong> install icon in the address bar.</li>
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle className="flex items-center gap-2 text-lg"><Server className="h-5 w-5 text-primary" /> System status</CardTitle>
            <CardDescription>{status.updatedAt ? `Checked ${timeAgo(status.updatedAt)}` : "Checking…"}</CardDescription>
          </div>
          <Button variant="outline" size="sm" onClick={status.reload} disabled={status.loading}>Recheck</Button>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          {status.error && !status.data ? (
            <p className="text-destructive">{status.error}</p>
          ) : (
            <>
              <Row label="API" ok={health?.status === "healthy"} value={health ? `${health.status} · v${health.version}` : "…"} />
              <Row label="Database" ok={!!health?.databaseReachable} value={health ? health.database : "…"} />
              <Row label="AI prediction model" ok={!!model?.model_loaded}
                value={model ? `${model.model_type} · ${model.feature_count} features` : "…"} />
              {health && !health.persistentStorage && (
                <div className="flex gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-amber-700 dark:text-amber-300">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <p>
                    Demo storage: data is kept in temporary server storage and can reset when the server restarts.
                    Connect a PostgreSQL database (<code>DATABASE_URL</code>) to keep data permanently.
                  </p>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

function Row({ label, value, ok }: { label: string; value: string; ok: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-border p-3">
      <span className="text-muted-foreground">{label}</span>
      <span className="flex items-center gap-2 text-right font-medium text-foreground">
        {value}
        <span className={cn("h-2 w-2 rounded-full", ok ? "bg-emerald-500" : "bg-amber-500")} />
      </span>
    </div>
  )
}
