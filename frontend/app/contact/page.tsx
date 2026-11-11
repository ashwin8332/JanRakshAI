"use client"

import React, { Suspense, useEffect, useState } from "react"
import { useSearchParams } from "next/navigation"
import { AlertCircle, CheckCircle2, Clock, Loader2, Mail, MapPin, MessageSquare, Phone, Send, ShieldAlert } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import SiteHeader from "@/components/site/site-header"
import SiteFooter from "@/components/site/site-footer"
import PageHero, { Highlight } from "@/components/site/page-hero"
import { errorMessage, publicAPI } from "@/lib/api"

const EMPTY = { name: "", email: "", phone: "", subject: "", message: "" }
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const MAX_MESSAGE = 5000

const CONTACTS = [
  { icon: Mail, label: "Email", value: "contact@janrakshai.in", href: "mailto:contact@janrakshai.in" },
  { icon: Phone, label: "Phone", value: "+91 22 2222 3333", href: "tel:+912222223333" },
  { icon: MapPin, label: "Address", value: "Mumbai, Maharashtra, India" },
  { icon: Clock, label: "Hours", value: "Mon – Fri, 9 AM – 6 PM IST" },
]

function ContactForm() {
  const params = useSearchParams()
  const [form, setForm] = useState(EMPTY)
  const [touched, setTouched] = useState<Record<string, boolean>>({})
  const [status, setStatus] = useState<"idle" | "sending" | "success" | "error">("idle")
  const [serverError, setServerError] = useState("")

  // Pre-fill the subject from links such as /contact?subject=Partnership%20enquiry
  useEffect(() => {
    const subject = params.get("subject")
    if (subject) setForm((f) => ({ ...f, subject: subject.slice(0, 200) }))
  }, [params])

  const errors = {
    name: !form.name.trim() ? "Please enter your name." : "",
    email: !form.email.trim() ? "Please enter your email." : !EMAIL_RE.test(form.email.trim()) ? "Enter a valid email address." : "",
    phone: form.phone && !/^[0-9+()\-.\s]{6,20}$/.test(form.phone) ? "Enter a valid phone number." : "",
    subject: !form.subject.trim() ? "Please add a subject." : "",
    message: form.message.trim().length < 10 ? "Please write at least 10 characters." : "",
  }
  const hasErrors = Object.values(errors).some(Boolean)

  const set = (k: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }))
  const blur = (k: string) => () => setTouched((t) => ({ ...t, [k]: true }))
  const show = (k: keyof typeof errors) => touched[k] && errors[k]

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setTouched({ name: true, email: true, phone: true, subject: true, message: true })
    if (hasErrors) return
    const website = (e.currentTarget.elements.namedItem("website") as HTMLInputElement | null)?.value || undefined
    setStatus("sending")
    setServerError("")
    try {
      await publicAPI.submitContact({
        name: form.name.trim(), email: form.email.trim(), subject: form.subject.trim(),
        message: form.message.trim(), phone: form.phone.trim() || undefined, website,
      })
      setStatus("success")
      setForm(EMPTY)
      setTouched({})
    } catch (err) {
      setServerError(errorMessage(err, "Something went wrong. Please try again."))
      setStatus("error")
    }
  }

  if (status === "success") {
    return (
      <div className="flex flex-col items-center gap-4 py-10 text-center" role="status">
        <span className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/15">
          <CheckCircle2 className="h-8 w-8 text-emerald-600 dark:text-emerald-400" />
        </span>
        <h3 className="text-xl font-semibold">Message sent</h3>
        <p className="max-w-sm text-sm text-muted-foreground">Thank you for reaching out. We usually reply within one working day.</p>
        <Button variant="outline" onClick={() => setStatus("idle")}>Send another message</Button>
      </div>
    )
  }

  const field = "aria-[invalid=true]:border-destructive aria-[invalid=true]:ring-destructive/20"
  return (
    <form onSubmit={submit} noValidate className="relative space-y-5">
      {/* Honeypot: hidden from people; bots that fill it are ignored by the server */}
      <div aria-hidden="true" style={{ position: "absolute", left: "-10000px", width: 1, height: 1, overflow: "hidden" }}>
        <label htmlFor="website">Website</label>
        <input id="website" name="website" type="text" tabIndex={-1} autoComplete="off" />
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="c-name">Full name *</Label>
          <Input id="c-name" placeholder="Your name" autoComplete="name" maxLength={120} value={form.name}
            onChange={set("name")} onBlur={blur("name")} aria-invalid={!!show("name")} className={field} />
          {show("name") && <p className="text-xs text-destructive">{errors.name}</p>}
        </div>
        <div className="space-y-2">
          <Label htmlFor="c-email">Email *</Label>
          <Input id="c-email" type="email" placeholder="you@example.com" autoComplete="email" maxLength={254} value={form.email}
            onChange={set("email")} onBlur={blur("email")} aria-invalid={!!show("email")} className={field} />
          {show("email") && <p className="text-xs text-destructive">{errors.email}</p>}
        </div>
        <div className="space-y-2">
          <Label htmlFor="c-phone">Phone (optional)</Label>
          <Input id="c-phone" type="tel" inputMode="tel" placeholder="+91 XXXXX XXXXX" autoComplete="tel" maxLength={20} value={form.phone}
            onChange={set("phone")} onBlur={blur("phone")} aria-invalid={!!show("phone")} className={field} />
          {show("phone") && <p className="text-xs text-destructive">{errors.phone}</p>}
        </div>
        <div className="space-y-2">
          <Label htmlFor="c-subject">Subject *</Label>
          <Input id="c-subject" placeholder="How can we help?" maxLength={200} value={form.subject}
            onChange={set("subject")} onBlur={blur("subject")} aria-invalid={!!show("subject")} className={field} />
          {show("subject") && <p className="text-xs text-destructive">{errors.subject}</p>}
        </div>
      </div>
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <Label htmlFor="c-message">Message *</Label>
          <span className="text-xs text-muted-foreground">{form.message.length}/{MAX_MESSAGE}</span>
        </div>
        <Textarea id="c-message" rows={6} placeholder="Tell us more..." maxLength={MAX_MESSAGE} value={form.message}
          onChange={set("message")} onBlur={blur("message")} aria-invalid={!!show("message")} className={field} />
        {show("message") && <p className="text-xs text-destructive">{errors.message}</p>}
      </div>

      {status === "error" && (
        <p role="alert" className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {serverError}
        </p>
      )}

      <Button type="submit" size="lg" disabled={status === "sending"} className="w-full bg-orange-500 text-white hover:bg-orange-600 sm:w-auto">
        {status === "sending" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
        {status === "sending" ? "Sending…" : "Send message"}
      </Button>
    </form>
  )
}

export default function ContactPage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteHeader />
      <PageHero
        icon={MessageSquare}
        eyebrow="Get in touch"
        title={<>Contact <Highlight>us</Highlight></>}
        description="Questions about JanRakshAI, a demo for your team or a partnership? Send us a message."
      />

      <section className="px-4 py-16 sm:px-6 lg:px-8">
        <div className="mx-auto grid max-w-6xl gap-8 lg:grid-cols-5">
          <aside className="space-y-5 lg:col-span-2">
            <div className="rounded-2xl border border-border bg-card p-6">
              <h2 className="text-lg font-semibold">Contact information</h2>
              <ul className="mt-5 space-y-5">
                {CONTACTS.map((c) => (
                  <li key={c.label} className="flex items-start gap-4">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"><c.icon className="h-5 w-5" /></span>
                    <div>
                      <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{c.label}</p>
                      {c.href ? (
                        <a href={c.href} className="font-medium text-foreground hover:text-primary">{c.value}</a>
                      ) : (
                        <p className="font-medium text-foreground">{c.value}</p>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-2xl border border-red-500/30 bg-gradient-to-br from-red-500/10 to-orange-500/10 p-6">
              <h2 className="flex items-center gap-2 text-lg font-semibold"><ShieldAlert className="h-5 w-5 text-red-500" /> Emergency?</h2>
              <p className="mt-2 text-sm text-muted-foreground">
                This form is not monitored around the clock. For urgent help, call the all-India emergency number.
              </p>
              <a href="tel:112" className="mt-4 flex items-center gap-2 text-3xl font-extrabold text-red-600 hover:text-red-500 dark:text-red-400">
                <Phone className="h-7 w-7" /> 112
              </a>
              <p className="mt-1 text-xs text-muted-foreground">Police 100 · Women helpline 1091 · Cyber crime 1930</p>
            </div>
          </aside>

          <div className="rounded-2xl border border-border bg-card p-6 shadow-sm sm:p-8 lg:col-span-3">
            <h2 className="text-lg font-semibold">Send a message</h2>
            <p className="mb-6 mt-1 text-sm text-muted-foreground">Fields marked * are required.</p>
            <Suspense fallback={<Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />}>
              <ContactForm />
            </Suspense>
          </div>
        </div>
      </section>

      <SiteFooter />
    </div>
  )
}
