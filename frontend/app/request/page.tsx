"use client"

import React, { useState } from "react"
import Link from "next/link"
import {
  AlertCircle, ArrowLeft, BadgeCheck, Building2, CheckCircle2, ClipboardList, GraduationCap, KeyRound, Loader2, Lock,
  Scale, Send, ShieldCheck, UserCheck,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import SiteHeader from "@/components/site/site-header"
import SiteFooter from "@/components/site/site-footer"
import PageHero, { Highlight } from "@/components/site/page-hero"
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
  { icon: ClipboardList, label: "Submit request", desc: "Fill in this form with your details." },
  { icon: UserCheck, label: "Verification", desc: "We verify your identity and affiliation." },
  { icon: KeyRound, label: "Approval", desc: "Approved requests receive sign-in details within 3–5 working days." },
]

const EMPTY = { name: "", email: "", phone: "", organization: "", role: "", reason: "" }
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

export default function RequestAccessPage() {
  const [form, setForm] = useState(EMPTY)
  const [touched, setTouched] = useState<Record<string, boolean>>({})
  const [status, setStatus] = useState<"idle" | "sending" | "success" | "error">("idle")
  const [serverError, setServerError] = useState("")

  const errors = {
    name: !form.name.trim() ? "Please enter your full name." : "",
    email: !form.email.trim() ? "Please enter your email." : !EMAIL_RE.test(form.email.trim()) ? "Enter a valid email address." : "",
    phone: form.phone && !/^[0-9+()\-.\s]{6,20}$/.test(form.phone) ? "Enter a valid phone number." : "",
    organization: !form.organization.trim() ? "Please enter your organisation." : "",
    role: !form.role ? "Please select your role." : "",
    reason: form.reason.trim().length < 20 ? "Please describe your need in at least 20 characters." : "",
  }
  const hasErrors = Object.values(errors).some(Boolean)
  const show = (k: keyof typeof errors) => touched[k] && errors[k]
  const set = (k: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }))
  const blur = (k: string) => () => setTouched((t) => ({ ...t, [k]: true }))

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setTouched({ name: true, email: true, phone: true, organization: true, role: true, reason: true })
    if (hasErrors) return
    const website = (e.currentTarget.elements.namedItem("website") as HTMLInputElement | null)?.value || undefined
    setStatus("sending")
    setServerError("")
    try {
      await publicAPI.submitAccessRequest({
        name: form.name.trim(), email: form.email.trim(), organization: form.organization.trim(), role: form.role,
        reason: form.reason.trim(), phone: form.phone.trim() || undefined, website,
      })
      setStatus("success")
    } catch (err) {
      setServerError(errorMessage(err, "Failed to submit. Please try again or email us directly."))
      setStatus("error")
    }
  }

  const field = "aria-[invalid=true]:border-destructive aria-[invalid=true]:ring-destructive/20"

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteHeader />
      <PageHero
        icon={Lock}
        eyebrow="Controlled access platform"
        title={<>Request <Highlight>platform access</Highlight></>}
        description="JanRakshAI is available to verified law enforcement, government and research teams. Tell us about yourself and we will be in touch."
      />

      <section className="px-4 py-16 sm:px-6 lg:px-8">
        <div className="mx-auto grid max-w-6xl gap-8 lg:grid-cols-5">
          <aside className="space-y-5 lg:col-span-2">
            <div className="rounded-2xl border border-border bg-card p-6">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Who can request access?</h2>
              <ul className="mt-5 space-y-4">
                {WHO.map((w) => (
                  <li key={w.label} className="flex items-center gap-4">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"><w.icon className="h-5 w-5" /></span>
                    <div>
                      <p className="font-medium">{w.label}</p>
                      <p className="text-sm text-muted-foreground">{w.desc}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-2xl border border-border bg-card p-6">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Review process</h2>
              <ol className="mt-5 space-y-5">
                {STEPS.map((s, i) => (
                  <li key={s.label} className="relative flex gap-4">
                    {i < STEPS.length - 1 && <span className="absolute left-5 top-11 h-[calc(100%-1.5rem)] w-px bg-border" aria-hidden />}
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-orange-500/15 text-orange-600 dark:text-orange-400"><s.icon className="h-5 w-5" /></span>
                    <div>
                      <p className="font-medium">{s.label}</p>
                      <p className="text-sm text-muted-foreground">{s.desc}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
            <p className="px-1 text-sm text-muted-foreground">
              Just want to look around? <Link href="/login" className="font-medium text-primary hover:underline">Try the demo accounts</Link>.
            </p>
          </aside>

          <div className="rounded-2xl border border-border bg-card p-6 shadow-sm sm:p-8 lg:col-span-3">
            {status === "success" ? (
              <div className="flex flex-col items-center gap-4 py-12 text-center" role="status">
                <span className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/15">
                  <BadgeCheck className="h-8 w-8 text-emerald-600 dark:text-emerald-400" />
                </span>
                <h2 className="text-2xl font-bold">Request submitted</h2>
                <p className="max-w-sm text-muted-foreground">
                  Thank you, {form.name.split(" ")[0] || "officer"}. We will verify your details and reply to {form.email} within 3–5 working days.
                </p>
                <Button asChild variant="outline"><Link href="/"><ArrowLeft className="mr-2 h-4 w-4" /> Back to home</Link></Button>
              </div>
            ) : (
              <>
                <h2 className="text-xl font-bold">Access request form</h2>
                <p className="mb-6 mt-1 text-sm text-muted-foreground">Fields marked * are required.</p>
                <form onSubmit={submit} noValidate className="relative space-y-5">
                  <div aria-hidden="true" style={{ position: "absolute", left: "-10000px", width: 1, height: 1, overflow: "hidden" }}>
                    <label htmlFor="website">Website</label>
                    <input id="website" name="website" type="text" tabIndex={-1} autoComplete="off" />
                  </div>
                  <div className="grid gap-5 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="r-name">Full name *</Label>
                      <Input id="r-name" placeholder="Your full name" autoComplete="name" maxLength={120} value={form.name}
                        onChange={set("name")} onBlur={blur("name")} aria-invalid={!!show("name")} className={field} />
                      {show("name") && <p className="text-xs text-destructive">{errors.name}</p>}
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="r-email">Official email *</Label>
                      <Input id="r-email" type="email" placeholder="official@police.gov.in" autoComplete="email" maxLength={254} value={form.email}
                        onChange={set("email")} onBlur={blur("email")} aria-invalid={!!show("email")} className={field} />
                      {show("email") && <p className="text-xs text-destructive">{errors.email}</p>}
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="r-phone">Phone (optional)</Label>
                      <Input id="r-phone" type="tel" inputMode="tel" placeholder="+91 98765 43210" autoComplete="tel" maxLength={20} value={form.phone}
                        onChange={set("phone")} onBlur={blur("phone")} aria-invalid={!!show("phone")} className={field} />
                      {show("phone") && <p className="text-xs text-destructive">{errors.phone}</p>}
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="r-org">Organisation *</Label>
                      <Input id="r-org" placeholder="Mumbai Police / IIT Bombay" autoComplete="organization" maxLength={200} value={form.organization}
                        onChange={set("organization")} onBlur={blur("organization")} aria-invalid={!!show("organization")} className={field} />
                      {show("organization") && <p className="text-xs text-destructive">{errors.organization}</p>}
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="r-role">Role / designation *</Label>
                    <Select value={form.role} onValueChange={(v) => { setForm((f) => ({ ...f, role: v })); setTouched((t) => ({ ...t, role: true })) }}>
                      <SelectTrigger id="r-role" aria-invalid={!!show("role")} className={`w-full ${field}`}>
                        <SelectValue placeholder="Select your role" />
                      </SelectTrigger>
                      <SelectContent>
                        {ROLES.map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}
                      </SelectContent>
                    </Select>
                    {show("role") && <p className="text-xs text-destructive">{errors.role}</p>}
                  </div>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="r-reason">Reason for access *</Label>
                      <span className="text-xs text-muted-foreground">{form.reason.length}/5000</span>
                    </div>
                    <Textarea id="r-reason" rows={5} maxLength={5000}
                      placeholder="Explain how you intend to use JanRakshAI and your current responsibilities…"
                      value={form.reason} onChange={set("reason")} onBlur={blur("reason")} aria-invalid={!!show("reason")} className={field} />
                    {show("reason") && <p className="text-xs text-destructive">{errors.reason}</p>}
                  </div>

                  {status === "error" && (
                    <p role="alert" className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {serverError}
                    </p>
                  )}

                  <Button type="submit" size="lg" disabled={status === "sending"} className="w-full bg-orange-500 text-white hover:bg-orange-600">
                    {status === "sending" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
                    {status === "sending" ? "Submitting…" : "Submit request"}
                  </Button>
                  <p className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Your details are visible only to platform administrators.
                  </p>
                </form>
              </>
            )}
          </div>
        </div>
      </section>

      <SiteFooter />
    </div>
  )
}
