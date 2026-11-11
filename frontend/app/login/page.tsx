"use client"

import React, { Suspense, useEffect, useState } from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { AlertCircle, Eye, EyeOff, Loader2, ShieldCheck, Siren } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { ThemeToggle } from "@/components/theme-toggle"
import { authAPI, errorMessage } from "@/lib/api"
import { getSession, homeFor, safeNext, saveSession } from "@/lib/auth"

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
      {/* Illustration panel (large screens) */}
      <div className="relative hidden w-1/2 items-center justify-center overflow-hidden bg-gradient-to-br from-slate-900 to-indigo-950 lg:flex">
        <div className="absolute inset-0 opacity-30">
          <div className="absolute left-10 top-10 h-72 w-72 rounded-full bg-indigo-600 blur-3xl" />
          <div className="absolute bottom-10 right-10 h-72 w-72 rounded-full bg-orange-500 blur-3xl" />
        </div>
        <img
          src="/login.png"
          alt="Analyst monitoring city safety dashboards"
          className="relative z-10 h-auto w-[85%] max-w-2xl object-contain drop-shadow-2xl"
        />
      </div>

      {/* Form */}
      <div className="relative flex w-full flex-col items-center justify-center bg-card px-4 py-10 sm:px-6 lg:w-1/2">
        <div className="absolute right-4 top-4">
          <ThemeToggle />
        </div>
        <div className="w-full max-w-md">
          <Link href="/" className="group mb-8 flex items-center justify-center gap-3">
            <div className="relative h-12 w-12 overflow-hidden rounded-full shadow-lg ring-2 ring-orange-400/60 transition-all group-hover:ring-orange-400">
              <img src="/logo.svg" alt="" className="h-full w-full object-cover" />
            </div>
            <div>
              <span className="text-xl font-bold tracking-tight text-foreground">
                JanRaksh<span className="text-orange-400">AI</span>
              </span>
              <p className="-mt-0.5 text-[10px] font-medium uppercase tracking-[0.2em] text-muted-foreground">
                Smart Safety Intelligence
              </p>
            </div>
          </Link>

          <Card className="border-border shadow-xl">
            <CardHeader className="text-center">
              <CardTitle className="text-2xl">Welcome back</CardTitle>
              <CardDescription>Sign in to the command center or your patrol unit</CardDescription>
            </CardHeader>
            <CardContent>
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

              <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                <div className="space-y-2">
                  <Label htmlFor="email">Email</Label>
                  <Input
                    id="email"
                    type="email"
                    inputMode="email"
                    autoComplete="username"
                    autoCapitalize="none"
                    placeholder="name@department.gov.in"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    disabled={busy}
                    required
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="password">Password</Label>
                  <div className="relative">
                    <Input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      placeholder="Enter your password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="pr-10"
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
                  <p className="text-xs text-muted-foreground">
                    Forgot your password? Ask your station administrator to reset it.
                  </p>
                </div>

                <Button type="submit" className="w-full" disabled={busy}>
                  {loading === "form" ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Signing in…</> : "Sign in"}
                </Button>
              </form>

              {demo?.enabled && demo.accounts && demo.password && (
                <div className="mt-6">
                  <div className="relative">
                    <div className="absolute inset-0 flex items-center">
                      <div className="w-full border-t border-border" />
                    </div>
                    <div className="relative flex justify-center text-xs uppercase">
                      <span className="bg-card px-2 text-muted-foreground">One-click demo access</span>
                    </div>
                  </div>
                  <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <Button
                      variant="outline"
                      className="h-auto flex-col items-start gap-0.5 py-3 text-left"
                      onClick={() => signIn(demo.accounts!.admin, demo.password!, "admin")}
                      disabled={busy}
                    >
                      <span className="flex items-center gap-2 font-semibold">
                        {loading === "admin" ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4 text-primary" />}
                        Demo Admin
                      </span>
                      <span className="text-xs font-normal text-muted-foreground">Command center</span>
                    </Button>
                    <Button
                      variant="outline"
                      className="h-auto flex-col items-start gap-0.5 py-3 text-left"
                      onClick={() => signIn(demo.accounts!.officer, demo.password!, "officer")}
                      disabled={busy}
                    >
                      <span className="flex items-center gap-2 font-semibold">
                        {loading === "officer" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Siren className="h-4 w-4 text-orange-400" />}
                        Demo Patrol
                      </span>
                      <span className="text-xs font-normal text-muted-foreground">Field patrol unit</span>
                    </Button>
                  </div>
                  <p className="mt-3 text-center text-xs text-muted-foreground">
                    Demo password: <code className="rounded bg-muted px-1.5 py-0.5 text-foreground">{demo.password}</code>
                  </p>
                </div>
              )}
            </CardContent>
          </Card>

          <p className="mt-6 text-center text-sm text-muted-foreground">
            Need access?{" "}
            <Link href="/request" className="text-primary hover:underline">
              Request an account
            </Link>
          </p>
        </div>
      </div>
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
