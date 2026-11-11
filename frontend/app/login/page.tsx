"use client"

import React, { Suspense, useEffect, useState } from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { AlertCircle, ArrowLeft, Eye, EyeOff, Languages, Loader2, Lock, Mail, ShieldCheck, Siren } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ThemeToggle } from "@/components/theme-toggle"
import { authAPI, errorMessage } from "@/lib/api"
import { getSession, homeFor, safeNext, saveSession } from "@/lib/auth"

const REMEMBER_KEY = "janrakshai.rememberEmail"
const REMEMBER_OFF_KEY = "janrakshai.rememberEmailOff"

type DemoInfo = { enabled: boolean; password?: string; accounts?: { admin: string; officer: string } }

function LoginForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const next = safeNext(searchParams.get("next"))
  const expired = searchParams.get("expired") === "1"

  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState<null | "form" | "admin" | "officer">(null)
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(expired ? "Your session has ended. Please sign in again." : null)
  const [demo, setDemo] = useState<DemoInfo | null>(null)
  const [capsLock, setCapsLock] = useState(false)
  const [remember, setRemember] = useState(true)

  // Restore a remembered email (never the password)
  useEffect(() => {
    try {
      const saved = localStorage.getItem(REMEMBER_KEY)
      if (saved) setEmail(saved)
      else if (localStorage.getItem(REMEMBER_OFF_KEY)) setRemember(false)
    } catch {
      // ignore storage errors
    }
  }, [])

  // Already signed in? Go straight to the right area.
  useEffect(() => {
    const session = getSession()
    if (session) router.replace(next ?? homeFor(session.user.role))
  }, [router, next])

  const [apiDown, setApiDown] = useState(false)
  useEffect(() => {
    authAPI
      .demo()
      .then((d) => {
        setDemo(d)
        setApiDown(false)
      })
      .catch(() => {
        setDemo({ enabled: false })
        setApiDown(true)
      })
  }, [])

  const signIn = async (mail: string, pass: string, kind: "form" | "admin" | "officer") => {
    setLoading(kind)
    setError(null)
    setInfo(null)
    try {
      const session = await authAPI.login(mail, pass)
      saveSession(session)
      if (kind === "form") {
        try {
          if (remember) {
            localStorage.setItem(REMEMBER_KEY, mail)
            localStorage.removeItem(REMEMBER_OFF_KEY)
          } else {
            localStorage.removeItem(REMEMBER_KEY)
            localStorage.setItem(REMEMBER_OFF_KEY, "1")
          }
        } catch {
          // ignore storage errors
        }
      }
      const target = next && (session.user.role === "ADMIN" || !next.startsWith("/admin")) ? next : homeFor(session.user.role)
      router.replace(target)
    } catch (err) {
      setError(errorMessage(err, "Sign in failed. Please try again."))
      setLoading(null)
    }
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!email.trim() || !password) {
      setError("Enter your email and password.")
      return
    }
    signIn(email.trim(), password, "form")
  }

  const busy = loading !== null

  return (
    <div className="flex min-h-dvh bg-background">
      {/* Illustration panel (large screens) – adapts to light and dark themes */}
      <aside className="relative hidden w-[46%] flex-col justify-between overflow-hidden bg-gradient-to-br from-indigo-50 via-white to-orange-50 p-10 dark:from-slate-900 dark:via-slate-950 dark:to-indigo-950 lg:flex xl:p-14">
        <div className="pointer-events-none absolute -left-24 top-10 h-80 w-80 rounded-full bg-indigo-400/25 blur-3xl dark:bg-indigo-600/30" />
        <div className="pointer-events-none absolute -bottom-10 right-0 h-80 w-80 rounded-full bg-orange-400/25 blur-3xl dark:bg-orange-500/20" />
        <Link href="/" className="relative z-10 flex w-fit items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" /> Back to home
        </Link>
        <img
          src="/media/login-illustration.webp"
          alt="Analyst monitoring city safety dashboards"
          className="relative z-10 mx-auto my-6 h-auto max-h-[58vh] w-auto max-w-full object-contain drop-shadow-2xl"
        />
        <div className="relative z-10">
          <h2 className="text-2xl font-bold tracking-tight text-foreground xl:text-3xl">Predict. Prevent. Protect.</h2>
          <p className="mt-2 max-w-md text-muted-foreground">One secure sign-in for the command centre and patrol units.</p>
          <ul className="mt-6 grid max-w-lg grid-cols-3 gap-3 text-xs">
            {[
              { icon: Lock, text: "Role-based access" },
              { icon: ShieldCheck, text: "Signed, expiring sessions" },
              { icon: Languages, text: "13 Indian languages" },
            ].map((f) => (
              <li key={f.text} className="rounded-xl border border-border bg-card/70 px-3 py-3 text-center text-muted-foreground backdrop-blur">
                <f.icon className="mx-auto mb-1.5 h-4 w-4 text-primary" /> {f.text}
              </li>
            ))}
          </ul>
        </div>
      </aside>

      {/* Form */}
      <main className="relative flex w-full flex-col items-center justify-center px-4 pb-10 pt-20 sm:px-6 lg:w-[54%] lg:py-16">
        <div className="absolute inset-x-4 top-4 flex items-center justify-between sm:inset-x-6">
          <Link href="/" className="flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground lg:invisible">
            <ArrowLeft className="h-4 w-4" /> Home
          </Link>
          <ThemeToggle />
        </div>

        <div className="w-full max-w-md">
          <Link href="/" className="group mb-8 flex items-center justify-center gap-3">
            <span className="relative h-12 w-12 overflow-hidden rounded-full shadow-lg ring-2 ring-orange-400/60 transition-all group-hover:ring-orange-400">
              <img src="/logo.svg" alt="" className="h-full w-full object-cover" />
            </span>
            <span>
              <span className="block text-xl font-bold tracking-tight text-foreground">
                JanRaksh<span className="text-orange-500">AI</span>
              </span>
              <span className="-mt-0.5 block text-[10px] font-medium uppercase tracking-[0.2em] text-muted-foreground">
                Smart Safety Intelligence
              </span>
            </span>
          </Link>

          <div className="rounded-2xl border border-border bg-card p-6 shadow-xl sm:p-8">
            <div className="mb-6 text-center">
              <h1 className="text-2xl font-bold tracking-tight text-foreground">Welcome back</h1>
              <p className="mt-1 text-sm text-muted-foreground">Sign in to the command centre or your patrol unit</p>
            </div>

            {apiDown && !error && (
              <div role="alert" className="mb-4 flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-700 dark:text-amber-300">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>The JanRakshAI server can&apos;t be reached right now. Check your connection and try again in a moment.</span>
              </div>
            )}
            {info && !error && (
              <div role="status" className="mb-4 rounded-lg border border-primary/30 bg-primary/10 px-3 py-2 text-sm text-foreground">
                {info}
              </div>
            )}
            {error && (
              <div role="alert" className="mb-4 flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {demo?.enabled && demo.accounts && demo.password && (
              <div className="mb-6">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">One-click demo</p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {[
                    { kind: "admin" as const, email: demo.accounts.admin, title: "Command centre", sub: "Administrator", icon: ShieldCheck, tone: "text-primary bg-primary/10" },
                    { kind: "officer" as const, email: demo.accounts.officer, title: "Patrol unit", sub: "Field officer", icon: Siren, tone: "text-orange-500 bg-orange-500/10" },
                  ].map((d) => (
                    <button
                      key={d.kind}
                      type="button"
                      onClick={() => signIn(d.email, demo.password!, d.kind)}
                      disabled={busy}
                      className="flex items-center gap-3 rounded-xl border border-border bg-background p-3 text-left transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md disabled:pointer-events-none disabled:opacity-60"
                    >
                      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${d.tone}`}>
                        {loading === d.kind ? <Loader2 className="h-5 w-5 animate-spin" /> : <d.icon className="h-5 w-5" />}
                      </span>
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold text-foreground">{d.title}</span>
                        <span className="block text-xs text-muted-foreground">{d.sub} demo</span>
                      </span>
                    </button>
                  ))}
                </div>
                <div className="relative mt-6">
                  <div className="absolute inset-0 flex items-center"><div className="w-full border-t border-border" /></div>
                  <p className="relative mx-auto w-fit bg-card px-2 text-xs uppercase text-muted-foreground">or sign in with your account</p>
                </div>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="email"
                    type="email"
                    inputMode="email"
                    autoComplete="username"
                    autoCapitalize="none"
                    placeholder="name@department.gov.in"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="h-11 pl-9"
                    disabled={busy}
                    required
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="password">Password</Label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    onKeyUp={(e) => setCapsLock(e.getModifierState?.("CapsLock") ?? false)}
                    onKeyDown={(e) => setCapsLock(e.getModifierState?.("CapsLock") ?? false)}
                    className="h-11 pl-9 pr-10"
                    disabled={busy}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {capsLock && <p className="text-xs text-amber-600 dark:text-amber-400">Caps Lock is on.</p>}
              </div>

              <div className="flex items-center justify-between gap-3 text-sm">
                <label className="flex cursor-pointer items-center gap-2 text-muted-foreground">
                  <input
                    type="checkbox"
                    checked={remember}
                    onChange={(e) => setRemember(e.target.checked)}
                    className="h-4 w-4 rounded border-border accent-[var(--primary)]"
                  />
                  Remember my email
                </label>
                <span className="text-xs text-muted-foreground">Forgot password? Ask your admin.</span>
              </div>

              <Button type="submit" size="lg" className="h-11 w-full" disabled={busy}>
                {loading === "form" ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Signing in…</> : "Sign in"}
              </Button>
            </form>

            {demo?.enabled && demo.password && (
              <p className="mt-4 text-center text-xs text-muted-foreground">
                Demo password: <code className="rounded bg-muted px-1.5 py-0.5 text-foreground">{demo.password}</code>
              </p>
            )}
          </div>

          <p className="mt-6 text-center text-sm text-muted-foreground">
            Need an account?{" "}
            <Link href="/request" className="font-medium text-primary hover:underline">Request access</Link>
          </p>
        </div>
      </main>
    </div>
  )
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center bg-background">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  )
}
