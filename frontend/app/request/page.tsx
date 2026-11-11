"use client"

import React, { useState } from "react"
import Link from "next/link"
import {
  Shield,
  User,
  Building2,
  Mail,
  Phone,
  Briefcase,
  MessageSquare,
  Send,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  Lock,
  Eye,
  Users,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { publicAPI } from "@/lib/api"

const honeypotValue = (e: React.FormEvent) =>
  ((e.currentTarget as HTMLFormElement).elements.namedItem("website") as HTMLInputElement | null)?.value || undefined

/* ─── Navbar ───────────────────────────────────────────────────────────────── */
function Navbar() {
  const [scrolled, setScrolled] = React.useState(false)
  React.useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40)
    window.addEventListener("scroll", onScroll)
    return () => window.removeEventListener("scroll", onScroll)
  }, [])
  const navLinks = [
    { href: "/about", label: "About" },
    { href: "/contact", label: "Contact" },
    { href: "/events", label: "Events" },
    { href: "/request", label: "Request" },
  ]
  return (
    <nav className={`fixed top-0 left-0 right-0 z-50 transition-all duration-500 ${scrolled ? "bg-slate-900/90 backdrop-blur-xl border-b border-white/10 shadow-2xl" : "bg-slate-950/80 backdrop-blur-xl border-b border-white/5"}`}>
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-20 items-center justify-between">
          <Link href="/" className="flex items-center gap-3 group">
            <div className="relative h-12 w-12 rounded-full overflow-hidden ring-2 ring-orange-400/60 group-hover:ring-orange-400 transition-all duration-300 shadow-lg shadow-orange-500/20">
              <img src="/logo.svg" alt="JanRakshAI" className="h-full w-full object-cover" />
            </div>
            <div className="hidden sm:block">
              <span className="text-xl font-bold text-white tracking-tight">JanRaksh<span className="text-orange-400">AI</span></span>
              <p className="text-[10px] text-white/50 font-medium uppercase tracking-[0.2em] -mt-0.5">Smart Safety Intelligence</p>
            </div>
          </Link>
          <div className="hidden md:flex items-center gap-1">
            {navLinks.map((l) => (
              <Link key={l.href} href={l.href} className="px-4 py-2 text-sm font-medium text-white/70 hover:text-white rounded-lg hover:bg-white/10 transition-all duration-200">{l.label}</Link>
            ))}
          </div>
          <div className="hidden md:flex items-center gap-3">
            <Link href="/login"><Button variant="ghost" className="text-white/80 hover:text-white hover:bg-white/10 border border-white/20 px-5">Sign In</Button></Link>
            <Link href="/login?demo=true"><Button className="bg-gradient-to-r from-orange-500 to-orange-600 hover:from-orange-600 hover:to-orange-700 text-white shadow-lg shadow-orange-500/25 px-5 border-0">Get Started</Button></Link>
          </div>
        </div>
      </div>
    </nav>
  )
}

const roles = [
  "Police Officer",
  "Station House Officer (SHO)",
  "Inspector / Sub-Inspector",
  "Deputy Superintendent of Police (DySP)",
  "Superintendent of Police (SP)",
  "IPS Officer",
  "Cybercrime Division",
  "Traffic Department",
  "Municipal / Government Official",
  "Research / Academic",
  "NGO / Civil Society",
  "Media / Press",
  "Other",
]

interface FormData {
  name: string
  email: string
  phone: string
  organization: string
  role: string
  reason: string
}

const EMPTY: FormData = { name: "", email: "", phone: "", organization: "", role: "", reason: "" }

export default function RequestAccessPage() {
  const [form, setForm] = useState<FormData>(EMPTY)
  const [submitted, setSubmitted] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const set = (k: keyof FormData) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setForm((prev) => ({ ...prev, [k]: e.target.value }))

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.name || !form.email || !form.organization || !form.role || !form.reason) {
      setError("Please fill in all required fields.")
      return
    }
    setLoading(true)
    setError(null)
    try {
      await publicAPI.submitAccessRequest({ ...form, phone: form.phone || undefined, website: honeypotValue(e) })
      setSubmitted(true)
    } catch {
      setError("Failed to submit. Please try again or email us directly.")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <Navbar />

      {/* Hero */}
      <section className="pt-40 pb-12 px-4 relative overflow-hidden">
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute top-0 right-1/3 w-[500px] h-[350px] bg-indigo-600/10 rounded-full blur-3xl" />
          <div className="absolute bottom-0 left-1/3 w-[400px] h-[250px] bg-orange-500/8 rounded-full blur-3xl" />
        </div>
        <div className="relative mx-auto max-w-3xl text-center">
          <div className="inline-flex items-center gap-2 bg-orange-500/10 border border-orange-500/20 rounded-full px-4 py-1.5 mb-6">
            <Lock className="h-4 w-4 text-orange-400" />
            <span className="text-sm text-orange-300 font-medium">Controlled Access Platform</span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-bold tracking-tight mb-4">
            Request Platform{" "}
            <span className="bg-gradient-to-r from-orange-400 to-orange-600 bg-clip-text text-transparent">Access</span>
          </h1>
          <p className="text-white/60 max-w-xl mx-auto leading-relaxed">
            JanRakshAI is a secured platform for authorised law enforcement personnel and government stakeholders. Submit your access request below for review.
          </p>
        </div>
      </section>

      <section className="pb-24 px-4">
        <div className="mx-auto max-w-5xl grid lg:grid-cols-5 gap-10">

          {/* Left sidebar – info */}
          <div className="lg:col-span-2 space-y-6">
            {/* Who can request */}
            <div className="bg-slate-800/40 border border-white/8 rounded-2xl p-6">
              <h3 className="text-sm font-semibold text-white/50 uppercase tracking-wider mb-4">Who Can Request Access?</h3>
              <ul className="space-y-3">
                {[
                  { icon: Shield, label: "Police Officers", sub: "All ranks, IPS to constable" },
                  { icon: Building2, label: "Government Agencies", sub: "Municipal & state bodies" },
                  { icon: Users, label: "Research Institutes", sub: "Approved academic use" },
                  { icon: Eye, label: "Oversight Bodies", sub: "Audit & compliance teams" },
                ].map((item, i) => (
                  <li key={i} className="flex items-start gap-3">
                    <div className="p-1.5 bg-indigo-500/10 rounded-lg mt-0.5">
                      <item.icon className="h-4 w-4 text-indigo-400" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-white/80">{item.label}</p>
                      <p className="text-xs text-white/40">{item.sub}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            {/* Process */}
            <div className="bg-slate-800/40 border border-white/8 rounded-2xl p-6">
              <h3 className="text-sm font-semibold text-white/50 uppercase tracking-wider mb-4">Review Process</h3>
              <ol className="space-y-4">
                {[
                  { step: "01", label: "Submit Request", desc: "Fill in this form with your credentials." },
                  { step: "02", label: "Background Check", desc: "Our team verifies your identity and affiliation." },
                  { step: "03", label: "Approval", desc: "Approved requests receive login credentials within 3–5 working days." },
                ].map((s) => (
                  <li key={s.step} className="flex items-start gap-3">
                    <span className="text-xs font-bold text-orange-400 bg-orange-500/10 border border-orange-500/20 rounded-full w-7 h-7 flex items-center justify-center shrink-0 mt-0.5">{s.step}</span>
                    <div>
                      <p className="text-sm font-semibold text-white/80">{s.label}</p>
                      <p className="text-xs text-white/40">{s.desc}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </div>

          {/* Right – form */}
          <div className="lg:col-span-3">
            {submitted ? (
              <div className="bg-slate-800/50 border border-emerald-500/30 rounded-2xl p-10 text-center h-full flex flex-col items-center justify-center gap-5">
                <div className="p-5 bg-emerald-500/10 rounded-full">
                  <CheckCircle2 className="h-12 w-12 text-emerald-400" />
                </div>
                <div>
                  <h3 className="text-2xl font-bold text-white mb-2">Request Submitted!</h3>
                  <p className="text-white/60 max-w-sm mx-auto text-sm leading-relaxed">
                    Your access request has been received. Our team will review your credentials and respond within 3–5 working days.
                  </p>
                </div>
                <div className="flex gap-3 flex-wrap justify-center">
                  <Link href="/"><Button variant="ghost" className="border border-white/20 text-white/70 hover:text-white hover:bg-white/10">Back to Home</Button></Link>
                  <Link href="/contact"><Button className="bg-gradient-to-r from-orange-500 to-orange-600 hover:from-orange-600 hover:to-orange-700 text-white border-0">Contact Us</Button></Link>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="relative bg-slate-800/40 border border-white/8 rounded-2xl p-7 space-y-5">
                {/* Honeypot: hidden from people, bots that fill it are ignored by the server */}
                <div aria-hidden="true" style={{ position: "absolute", left: "-10000px", width: 1, height: 1, overflow: "hidden" }}>
                  <label htmlFor="website">Website</label>
                  <input id="website" name="website" type="text" tabIndex={-1} autoComplete="off" />
                </div>
                <h2 className="text-xl font-bold text-white mb-1">Access Request Form</h2>
                <p className="text-white/40 text-sm pb-2">All fields marked * are required.</p>

                {error && (
                  <div className="flex items-center gap-2 bg-red-500/10 border border-red-500/30 rounded-lg px-4 py-3 text-red-300 text-sm">
                    <AlertCircle className="h-4 w-4 shrink-0" /> {error}
                  </div>
                )}

                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-xs text-white/50 font-medium uppercase tracking-wider">Full Name *</label>
                    <div className="relative">
                      <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-white/30" />
                      <input value={form.name} onChange={set("name")} placeholder="Your full name"
                        className="w-full bg-slate-900/60 border border-white/10 rounded-lg pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-white/25 focus:outline-none focus:border-indigo-500/60 transition-colors" />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs text-white/50 font-medium uppercase tracking-wider">Email Address *</label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-white/30" />
                      <input type="email" value={form.email} onChange={set("email")} placeholder="official@police.gov.in"
                        className="w-full bg-slate-900/60 border border-white/10 rounded-lg pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-white/25 focus:outline-none focus:border-indigo-500/60 transition-colors" />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs text-white/50 font-medium uppercase tracking-wider">Phone</label>
                    <div className="relative">
                      <Phone className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-white/30" />
                      <input value={form.phone} onChange={set("phone")} placeholder="+91 98765 43210"
                        className="w-full bg-slate-900/60 border border-white/10 rounded-lg pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-white/25 focus:outline-none focus:border-indigo-500/60 transition-colors" />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs text-white/50 font-medium uppercase tracking-wider">Organisation *</label>
                    <div className="relative">
                      <Building2 className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-white/30" />
                      <input value={form.organization} onChange={set("organization")} placeholder="Mumbai Police / IIT Bombay"
                        className="w-full bg-slate-900/60 border border-white/10 rounded-lg pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-white/25 focus:outline-none focus:border-indigo-500/60 transition-colors" />
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs text-white/50 font-medium uppercase tracking-wider">Role / Designation *</label>
                  <div className="relative">
                    <Briefcase className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-white/30 pointer-events-none" />
                    <select value={form.role} onChange={set("role")}
                      className="w-full bg-slate-900/60 border border-white/10 rounded-lg pl-10 pr-4 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500/60 transition-colors appearance-none">
                      <option value="" disabled>Select your role…</option>
                      {roles.map((r) => <option key={r} value={r}>{r}</option>)}
                    </select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs text-white/50 font-medium uppercase tracking-wider">Reason for Access *</label>
                  <div className="relative">
                    <MessageSquare className="absolute left-3 top-3.5 h-4 w-4 text-white/30" />
                    <textarea value={form.reason} onChange={set("reason")} rows={4} placeholder="Explain how you intend to use JanRakshAI and your current responsibilities…"
                      className="w-full bg-slate-900/60 border border-white/10 rounded-lg pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-white/25 focus:outline-none focus:border-indigo-500/60 transition-colors resize-none" />
                  </div>
                </div>

                <Button type="submit" disabled={loading}
                  className="w-full bg-gradient-to-r from-orange-500 to-orange-600 hover:from-orange-600 hover:to-orange-700 text-white border-0 h-11 text-sm font-semibold shadow-lg shadow-orange-500/20">
                  {loading ? "Submitting…" : (
                    <><Send className="mr-2 h-4 w-4" /> Submit Access Request</>
                  )}
                </Button>
                <p className="text-center text-xs text-white/30">Your data is handled securely and never shared with third parties.</p>
              </form>
            )}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-white/5 py-10 px-4">
        <div className="mx-auto max-w-7xl flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-white/40 text-sm">
            <Shield className="h-4 w-4" />
            <span>© 2026 JanRakshAI. All rights reserved.</span>
          </div>
          <div className="flex items-center gap-6 text-sm text-white/40">
            {["/about", "/contact", "/events", "/request"].map((href) => (
              <Link key={href} href={href} className="hover:text-white/70 transition-colors capitalize">{href.replace("/", "")}</Link>
            ))}
          </div>
        </div>
      </footer>
    </div>
  )
}
