"use client"

import React, { useState } from "react"
import { BadgeCheck, Building2, ClipboardList, GraduationCap, KeyRound, Lock, Scale, Send, ShieldCheck, UserCheck } from "lucide-react"
import { VStack, HStack } from "@astryxdesign/core/Stack"
import { Grid, GridSpan } from "@astryxdesign/core/Grid"
import { Card } from "@astryxdesign/core/Card"
import { Heading, Text } from "@astryxdesign/core/Text"
import { Button } from "@astryxdesign/core/Button"
import { Icon } from "@astryxdesign/core/Icon"
import { Link } from "@astryxdesign/core/Link"
import { TextInput } from "@astryxdesign/core/TextInput"
import { TextArea } from "@astryxdesign/core/TextArea"
import { Selector } from "@astryxdesign/core/Selector"
import { Banner } from "@astryxdesign/core/Banner"
import { List, ListItem } from "@astryxdesign/core/List"
import SiteHeader from "@/components/site/site-header"
import SiteFooter from "@/components/site/site-footer"
import PageHero from "@/components/site/page-hero"
import { EmptyState } from "@/components/page-states"
import { errorMessage, publicAPI } from "@/lib/api"

const ROLES = [
  "Police Officer", "Station House Officer (SHO)", "Inspector / Sub-Inspector", "Deputy Superintendent of Police (DySP)",
  "Superintendent of Police (SP)", "IPS Officer", "Cybercrime Division", "Traffic Department",
  "Municipal / Government Official", "Research / Academic", "NGO / Civil Society", "Media / Press", "Other",
]
const WHO = [
  { icon: ShieldCheck, label: "Police officers", desc: "All ranks, IPS to constable" },
  { icon: Building2, label: "Government agencies", desc: "Municipal and state bodies" },
  { icon: GraduationCap, label: "Research institutes", desc: "Approved academic use" },
  { icon: Scale, label: "Oversight bodies", desc: "Audit and compliance teams" },
]
const STEPS = [
  { icon: ClipboardList, label: "Submit this form", desc: "Tell us who you are and why you need access." },
  { icon: UserCheck, label: "Verification", desc: "We check your identity and affiliation." },
  { icon: KeyRound, label: "Approval", desc: "Approved requests get sign-in details within 3 to 5 working days." },
]
const EMPTY = { name: "", email: "", phone: "", organization: "", role: "", reason: "" }
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

export default function RequestAccessPage() {
  const [form, setForm] = useState(EMPTY)
  const [website, setWebsite] = useState("")
  const [tried, setTried] = useState(false)
  const [status, setStatus] = useState<"idle" | "sending" | "success" | "error">("idle")
  const [serverError, setServerError] = useState("")

  const errors = {
    name: !form.name.trim() ? "Enter your full name." : "",
    email: !form.email.trim() ? "Enter your email." : !EMAIL_RE.test(form.email.trim()) ? "Enter a valid email address." : "",
    phone: form.phone && !/^[0-9+()\-.\s]{6,20}$/.test(form.phone) ? "Enter a valid phone number." : "",
    organization: !form.organization.trim() ? "Enter your organisation." : "",
    role: !form.role ? "Choose your role." : "",
    reason: form.reason.trim().length < 20 ? "Describe your need in at least 20 characters." : "",
  }
  const err = (k: keyof typeof errors) => (tried && errors[k] ? { type: "error" as const, message: errors[k] } : undefined)
  const set = (k: keyof typeof EMPTY) => (v: string) => setForm((f) => ({ ...f, [k]: v }))

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setTried(true)
    if (Object.values(errors).some(Boolean)) return
    setStatus("sending")
    setServerError("")
    try {
      await publicAPI.submitAccessRequest({
        name: form.name.trim(), email: form.email.trim(), organization: form.organization.trim(), role: form.role,
        reason: form.reason.trim(), phone: form.phone.trim() || undefined, website: website || undefined,
      })
      setStatus("success")
    } catch (e2) {
      setServerError(errorMessage(e2, "Could not submit. Please try again or email us."))
      setStatus("error")
    }
  }

  return (
    <VStack gap={0} className="min-h-dvh bg-body">
      <SiteHeader />
      <PageHero icon={Lock} eyebrow="Controlled access" title="Request platform access" description="JanRakshAI is available to verified law enforcement, government and research teams." />
      <Grid columns={1} gap={6} className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6 lg:grid-cols-5 lg:px-8">
        <GridSpan className="lg:col-span-2">
          <VStack gap={4}>
            <Card>
              <VStack gap={2}>
                <Heading level={3}>Who can request access</Heading>
                <List edge="flush" density="compact">
                  {WHO.map((w) => <ListItem key={w.label} startContent={<Icon icon={w.icon} size="sm" color="accent" />} label={w.label} description={w.desc} />)}
                </List>
              </VStack>
            </Card>
            <Card>
              <VStack gap={2}>
                <Heading level={3}>Review process</Heading>
                <List edge="flush" density="compact" listStyle="decimal">
                  {STEPS.map((s) => <ListItem key={s.label} label={s.label} description={s.desc} />)}
                </List>
              </VStack>
            </Card>
            <Text type="supporting">Just looking around? <Link href="/login">Try the demo accounts</Link>.</Text>
          </VStack>
        </GridSpan>
        <GridSpan className="lg:col-span-3">
          <Card>
            {status === "success" ? (
              <EmptyState icon={BadgeCheck} title="Request submitted" description={`Thank you, ${form.name.split(" ")[0] || "officer"}. We will verify your details and reply to ${form.email} within 3 to 5 working days.`} action={<Button label="Back to home" variant="secondary" href="/" />} />
            ) : (
              <form onSubmit={submit} noValidate>
                <VStack gap={4}>
                  <Heading level={2}>Access request</Heading>
                  <input name="website" value={website} onChange={(e) => setWebsite(e.target.value)} tabIndex={-1} autoComplete="off" aria-hidden="true" className="sr-only" />
                  <Grid columns={{ minWidth: 220, repeat: "fit" }} gap={4}>
                    <TextInput label="Full name" value={form.name} onChange={set("name")} autoComplete="name" status={err("name")} />
                    <TextInput label="Official email" type="email" value={form.email} onChange={set("email")} placeholder="official@police.gov.in" autoComplete="email" status={err("email")} />
                    <TextInput label="Phone" type="tel" value={form.phone} onChange={set("phone")} isOptional autoComplete="tel" status={err("phone")} />
                    <TextInput label="Organisation" value={form.organization} onChange={set("organization")} placeholder="Mumbai Police" autoComplete="organization" status={err("organization")} />
                  </Grid>
                  <Selector label="Role or designation" value={form.role} onChange={set("role")} placeholder="Choose your role" options={ROLES} status={err("role")} width="100%" />
                  <TextArea label="Why you need access" value={form.reason} onChange={set("reason")} rows={5} maxLength={5000} placeholder="How you intend to use JanRakshAI and your current responsibilities" status={err("reason")} />
                  {status === "error" && <Banner status="error" title={serverError} collapsible={false} />}
                  <HStack gap={3} vAlign="center" wrap="wrap">
                    <Button label="Submit request" type="submit" variant="primary" icon={<Icon icon={Send} size="sm" />} isLoading={status === "sending"} />
                    <Text type="supporting">Only platform administrators can see your details.</Text>
                  </HStack>
                </VStack>
              </form>
            )}
          </Card>
        </GridSpan>
      </Grid>
      <SiteFooter />
    </VStack>
  )
}
