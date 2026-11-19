"use client"

import React, { Suspense, useEffect, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { ArrowLeft, Lock, Mail, ShieldCheck, Siren } from "lucide-react"
import { VStack, HStack } from "@astryxdesign/core/Stack"
import { Grid } from "@astryxdesign/core/Grid"
import { Card } from "@astryxdesign/core/Card"
import { Heading, Text } from "@astryxdesign/core/Text"
import { Button } from "@astryxdesign/core/Button"
import { Icon } from "@astryxdesign/core/Icon"
import { Link } from "@astryxdesign/core/Link"
import { TextInput } from "@astryxdesign/core/TextInput"
import { CheckboxInput } from "@astryxdesign/core/CheckboxInput"
import { ClickableCard } from "@astryxdesign/core/ClickableCard"
import { Banner } from "@astryxdesign/core/Banner"
import { Divider } from "@astryxdesign/core/Divider"
import { Code } from "@astryxdesign/core/Code"
import { Spinner } from "@astryxdesign/core/Spinner"
import { BrandMark } from "@/components/brand"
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
  const demoCards = demo?.enabled && demo.accounts && demo.password
    ? [
        { kind: "admin" as const, email: demo.accounts.admin, title: "Command centre", sub: "Administrator demo", icon: ShieldCheck },
        { kind: "officer" as const, email: demo.accounts.officer, title: "Patrol unit", sub: "Field officer demo", icon: Siren },
      ]
    : []

  return (
    <VStack gap={6} className="w-full max-w-md">
      <VStack gap={3} hAlign="center">
        <BrandMark size={64} label="JanRakshAI" />
        <Heading level={1} justify="center">Sign in to JanRakshAI</Heading>
        <Text type="body" color="secondary" justify="center">Command centre or patrol unit</Text>
      </VStack>

      {apiDown && <Banner status="error" title="The server cannot be reached" description="Check your connection and try again in a moment." collapsible={false} />}
      {info && <Banner status="info" title={info} collapsible={false} />}

      <Card>
        <VStack gap={5}>
          {demoCards.length > 0 && (
            <VStack gap={2}>
              <Text type="label" color="secondary">One-click demo</Text>
              <Grid columns={2} gap={3}>
                {demoCards.map((d) => (
                  <ClickableCard key={d.kind} label={`Sign in as ${d.title} demo`} onClick={() => !busy && signIn(d.email, demo!.password!, d.kind)}>
                    <VStack gap={1}>
                      {loading === d.kind ? <Spinner size="sm" label="Signing in" /> : <Icon icon={d.icon} size="md" color="accent" />}
                      <Text type="label">{d.title}</Text>
                      <Text type="supporting">{d.sub}</Text>
                    </VStack>
                  </ClickableCard>
                ))}
              </Grid>
              <Divider />
            </VStack>
          )}
          <form onSubmit={handleSubmit} noValidate>
            <VStack gap={4}>
              <TextInput label="Email" type="email" value={email} onChange={setEmail} startIcon={Mail} autoComplete="username" placeholder="name@department.gov.in" />
              <TextInput
                label="Password"
                type="password"
                value={password}
                onChange={setPassword}
                startIcon={Lock}
                autoComplete="current-password"
                onKeyDown={(e) => setCapsLock(e.getModifierState?.("CapsLock") ?? false)}
                status={capsLock ? { type: "warning", message: "Caps Lock is on." } : undefined}
              />
              <HStack hAlign="between" vAlign="center" wrap="wrap" gap={2}>
                <CheckboxInput label="Remember my email" value={remember} onChange={setRemember} size="sm" />
                <Text type="supporting">Forgot your password? Ask your administrator.</Text>
              </HStack>
              {error && <Banner status="error" title={error} collapsible={false} />}
              <Button label="Sign in" type="submit" variant="primary" size="lg" width="100%" isLoading={loading === "form"} isDisabled={busy} />
              {demo?.enabled && demo.password && (
                <Text type="supporting" justify="center">Demo password: <Code>{demo.password}</Code></Text>
              )}
            </VStack>
          </form>
        </VStack>
      </Card>

      <Text type="supporting" justify="center">Need an account? <Link href="/request">Request access</Link></Text>
    </VStack>
  )
}

export default function LoginPage() {
  return (
    <VStack gap={0} className="min-h-dvh bg-body">
      <HStack hAlign="between" vAlign="center" padding={4}>
        <Link href="/" isStandalone>
          <HStack gap={1} vAlign="center"><Icon icon={ArrowLeft} size="sm" /> Home</HStack>
        </Link>
        <ThemeToggle />
      </HStack>
      <VStack gap={0} hAlign="center" className="flex-1 px-4 pb-12 pt-4">
        <Suspense fallback={<Spinner label="Loading" />}>
          <LoginForm />
        </Suspense>
      </VStack>
    </VStack>
  )
}
