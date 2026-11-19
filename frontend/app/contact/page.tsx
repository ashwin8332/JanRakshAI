"use client"

import React, { Suspense, useEffect, useState } from "react"
import { useSearchParams } from "next/navigation"
import { CheckCircle2, Clock, Mail, MapPin, MessageSquare, Phone, Send, ShieldAlert } from "lucide-react"
import { VStack, HStack } from "@astryxdesign/core/Stack"
import { Grid, GridSpan } from "@astryxdesign/core/Grid"
import { Card } from "@astryxdesign/core/Card"
import { Heading, Text } from "@astryxdesign/core/Text"
import { Button } from "@astryxdesign/core/Button"
import { Icon } from "@astryxdesign/core/Icon"
import { Link } from "@astryxdesign/core/Link"
import { TextInput } from "@astryxdesign/core/TextInput"
import { TextArea } from "@astryxdesign/core/TextArea"
import { Banner } from "@astryxdesign/core/Banner"
import { List, ListItem } from "@astryxdesign/core/List"
import SiteHeader from "@/components/site/site-header"
import SiteFooter from "@/components/site/site-footer"
import PageHero from "@/components/site/page-hero"
import { EmptyState } from "@/components/page-states"
import { errorMessage, publicAPI } from "@/lib/api"

const EMPTY = { name: "", email: "", phone: "", subject: "", message: "" }
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const MAX_MESSAGE = 5000

const CONTACTS = [
  { icon: Mail, label: "Email", value: "contact@janrakshai.in", href: "mailto:contact@janrakshai.in" },
  { icon: Phone, label: "Phone", value: "+91 22 2222 3333", href: "tel:+912222223333" },
  { icon: MapPin, label: "Address", value: "Mumbai, Maharashtra, India" },
  { icon: Clock, label: "Hours", value: "Monday to Friday, 9:00 to 18:00 IST" },
]

function ContactForm() {
  const params = useSearchParams()
  const [form, setForm] = useState(EMPTY)
  const [website, setWebsite] = useState("")
  const [tried, setTried] = useState(false)
  const [status, setStatus] = useState<"idle" | "sending" | "success" | "error">("idle")
  const [serverError, setServerError] = useState("")

  useEffect(() => {
    const subject = params.get("subject")
    if (subject) setForm((f) => ({ ...f, subject: subject.slice(0, 200) }))
  }, [params])

  const errors = {
    name: !form.name.trim() ? "Enter your name." : "",
    email: !form.email.trim() ? "Enter your email." : !EMAIL_RE.test(form.email.trim()) ? "Enter a valid email address." : "",
    phone: form.phone && !/^[0-9+()\-.\s]{6,20}$/.test(form.phone) ? "Enter a valid phone number." : "",
    subject: !form.subject.trim() ? "Add a subject." : "",
    message: form.message.trim().length < 10 ? "Write at least 10 characters." : "",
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
      await publicAPI.submitContact({
        name: form.name.trim(), email: form.email.trim(), subject: form.subject.trim(), message: form.message.trim(),
        phone: form.phone.trim() || undefined, website: website || undefined,
      })
      setStatus("success")
    } catch (err2) {
      setServerError(errorMessage(err2, "Could not send your message. Please email us instead."))
      setStatus("error")
    }
  }

  if (status === "success") {
    return (
      <EmptyState
        icon={CheckCircle2}
        title="Message sent"
        description={`Thank you, ${form.name.split(" ")[0] || "there"}. We reply to ${form.email} within two working days.`}
        action={<Button label="Back to home" variant="secondary" href="/" />}
      />
    )
  }

  return (
    <form onSubmit={submit} noValidate>
      <VStack gap={4}>
        <Heading level={2}>Send us a message</Heading>
        <input name="website" value={website} onChange={(e) => setWebsite(e.target.value)} tabIndex={-1} autoComplete="off" aria-hidden="true" className="sr-only" />
        <Grid columns={{ minWidth: 220, repeat: "fit" }} gap={4}>
          <TextInput label="Name" value={form.name} onChange={set("name")} autoComplete="name" status={err("name")} />
          <TextInput label="Email" type="email" value={form.email} onChange={set("email")} autoComplete="email" status={err("email")} />
          <TextInput label="Phone" type="tel" value={form.phone} onChange={set("phone")} autoComplete="tel" isOptional status={err("phone")} />
          <TextInput label="Subject" value={form.subject} onChange={set("subject")} placeholder="How can we help?" status={err("subject")} />
        </Grid>
        <TextArea label="Message" value={form.message} onChange={set("message")} rows={6} maxLength={MAX_MESSAGE} placeholder="Tell us more" status={err("message")} description={`${form.message.length} of ${MAX_MESSAGE} characters`} />
        {status === "error" && <Banner status="error" title={serverError} collapsible={false} />}
        <HStack>
          <Button label="Send message" type="submit" variant="primary" icon={<Icon icon={Send} size="sm" />} isLoading={status === "sending"} />
        </HStack>
      </VStack>
    </form>
  )
}

export default function ContactPage() {
  return (
    <VStack gap={0} className="min-h-dvh bg-body">
      <SiteHeader />
      <PageHero icon={MessageSquare} eyebrow="Get in touch" title="Contact us" description="Questions about JanRakshAI, a demo for your team, or a partnership? Send us a message." />
      <Grid columns={1} gap={6} className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6 lg:grid-cols-3 lg:px-8">
        <VStack gap={4}>
          <Card>
            <VStack gap={2}>
              <Heading level={3}>Contact details</Heading>
              <List edge="flush" density="compact">
                {CONTACTS.map((c) => (
                  <ListItem key={c.label} startContent={<Icon icon={c.icon} size="sm" color="secondary" />} label={c.label} description={c.href ? <Link href={c.href}>{c.value}</Link> : c.value} />
                ))}
              </List>
            </VStack>
          </Card>
          <Banner status="error" title="Emergency?" description="Do not use this form. Call 112, India's emergency number." icon={<Icon icon={ShieldAlert} size="sm" />} collapsible={false} endContent={<Button label="Call 112" variant="destructive" size="sm" href="tel:112" />} />
        </VStack>
        <GridSpan className="lg:col-span-2">
          <Card>
            <Suspense fallback={null}>
              <ContactForm />
            </Suspense>
          </Card>
        </GridSpan>
      </Grid>
      <SiteFooter />
    </VStack>
  )
}
