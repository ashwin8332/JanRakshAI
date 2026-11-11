"use client"

import React, { useState } from "react"
import Link from "next/link"
import {
  Shield,
  Mail,
  Phone,
  MapPin,
  Send,
  MessageSquare,
  Clock,
  CheckCircle2,
  AlertCircle,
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
          </div>
        </div>
      </div>
    </nav>
  )
}

/* ─── Footer ───────────────────────────────────────────────────────────────── */
function Footer() {
  return (
    <footer className="border-t border-white/10 bg-slate-950 py-12 text-center text-white/50 text-sm">
      <p>&copy; {new Date().getFullYear()} JanRakshAI. All rights reserved.</p>
    </footer>
  )
}

export default function ContactPage() {
  const [form, setForm] = useState({ name: "", email: "", subject: "", message: "", phone: "" })
  const [status, setStatus] = useState<"idle" | "sending" | "success" | "error">("idle")

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setStatus("sending")
    try {
      await publicAPI.submitContact({ ...form, phone: form.phone || undefined, website: honeypotValue(e) })
      setStatus("success")
      setForm({ name: "", email: "", subject: "", message: "", phone: "" })
    } catch {
      setStatus("error")
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <Navbar />

      {/* Hero */}
      <section className="relative pt-32 pb-16 overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-b from-indigo-600/10 via-transparent to-transparent" />
        <div className="relative mx-auto max-w-4xl px-4 text-center">
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-300 text-sm font-medium mb-8">
            <MessageSquare className="w-4 h-4" />
            Get In Touch
          </div>
          <h1 className="text-4xl md:text-5xl font-bold mb-6">
            Contact <span className="text-orange-400">Us</span>
          </h1>
          <p className="text-lg text-white/60 max-w-xl mx-auto">
            Have questions about JanRakshAI? We&apos;d love to hear from you. Fill out the form below or reach us directly.
          </p>
        </div>
      </section>

      {/* Content */}
      <section className="pb-20">
        <div className="mx-auto max-w-6xl px-4">
          <div className="grid lg:grid-cols-5 gap-12">
            {/* Contact Details */}
            <div className="lg:col-span-2 space-y-6">
              <div className="bg-gradient-to-b from-white/[0.06] to-white/[0.02] border border-white/10 rounded-2xl p-6">
                <h3 className="text-lg font-semibold text-white mb-6">Contact Information</h3>
                {[
                  { icon: Mail, label: "Email", value: "contact@janrakshai.in", href: "mailto:contact@janrakshai.in" },
                  { icon: Phone, label: "Phone", value: "+91 22 2222 3333", href: "tel:+912222223333" },
                  { icon: MapPin, label: "Address", value: "Mumbai, Maharashtra, India" },
                  { icon: Clock, label: "Hours", value: "Mon – Fri, 9 AM – 6 PM IST" },
                ].map((c) => (
                  <div key={c.label} className="flex items-start gap-4 mb-5 last:mb-0">
                    <div className="w-10 h-10 rounded-lg bg-indigo-500/20 flex items-center justify-center flex-none">
                      <c.icon className="w-5 h-5 text-indigo-400" />
                    </div>
                    <div>
                      <p className="text-xs text-white/50 font-medium uppercase tracking-wider mb-1">{c.label}</p>
                      {c.href ? (
                        <a href={c.href} className="text-sm text-white/80 hover:text-orange-400 transition-colors">{c.value}</a>
                      ) : (
                        <p className="text-sm text-white/80">{c.value}</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <div className="bg-gradient-to-br from-orange-500/10 to-indigo-500/10 border border-orange-500/20 rounded-2xl p-6">
                <h3 className="text-lg font-semibold text-white mb-2">Emergency?</h3>
                <p className="text-sm text-white/60 mb-4">For urgent safety concerns, please contact your local police station or dial emergency services.</p>
                <a href="tel:112" className="flex items-center gap-2 text-2xl font-bold text-orange-400 hover:text-orange-300">
                  <Phone className="h-6 w-6" /> 112
                </a>
                <p className="text-xs text-white/50 mt-1">All-India emergency number (police, fire, ambulance) · Police: 100 · Women helpline: 1091</p>
              </div>
            </div>

            {/* Form */}
            <div className="lg:col-span-3">
              <div className="bg-gradient-to-b from-white/[0.06] to-white/[0.02] border border-white/10 rounded-2xl p-8">
                <h3 className="text-lg font-semibold text-white mb-6">Send a Message</h3>

                {status === "success" && (
                  <div className="flex items-center gap-3 bg-emerald-500/10 border border-emerald-500/20 rounded-xl p-4 mb-6">
                    <CheckCircle2 className="w-5 h-5 text-emerald-400 flex-none" />
                    <p className="text-sm text-emerald-300">Message sent successfully! We&apos;ll respond within 24 hours.</p>
                  </div>
                )}
                {status === "error" && (
                  <div className="flex items-center gap-3 bg-red-500/10 border border-red-500/20 rounded-xl p-4 mb-6">
                    <AlertCircle className="w-5 h-5 text-red-400 flex-none" />
                    <p className="text-sm text-red-300">Something went wrong. Please try again.</p>
                  </div>
                )}

                <form onSubmit={handleSubmit} className="relative space-y-5">
                {/* Honeypot: hidden from people, bots that fill it are ignored by the server */}
                <div aria-hidden="true" style={{ position: "absolute", left: "-10000px", width: 1, height: 1, overflow: "hidden" }}>
                  <label htmlFor="website">Website</label>
                  <input id="website" name="website" type="text" tabIndex={-1} autoComplete="off" />
                </div>
                  <div className="grid sm:grid-cols-2 gap-5">
                    <div>
                      <label className="block text-xs text-white/50 font-medium uppercase tracking-wider mb-2">Full Name *</label>
                      <input
                        type="text"
                        required
                        value={form.name}
                        onChange={(e) => setForm({ ...form, name: e.target.value })}
                        className="w-full px-4 py-3 rounded-xl bg-white/5 border border-white/10 text-white placeholder-white/30 text-sm focus:outline-none focus:border-indigo-400/50 focus:ring-1 focus:ring-indigo-400/30 transition-all"
                        placeholder="Your name"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-white/50 font-medium uppercase tracking-wider mb-2">Email *</label>
                      <input
                        type="email"
                        required
                        value={form.email}
                        onChange={(e) => setForm({ ...form, email: e.target.value })}
                        className="w-full px-4 py-3 rounded-xl bg-white/5 border border-white/10 text-white placeholder-white/30 text-sm focus:outline-none focus:border-indigo-400/50 focus:ring-1 focus:ring-indigo-400/30 transition-all"
                        placeholder="you@example.com"
                      />
                    </div>
                  </div>
                  <div className="grid sm:grid-cols-2 gap-5">
                    <div>
                      <label className="block text-xs text-white/50 font-medium uppercase tracking-wider mb-2">Phone</label>
                      <input
                        type="tel"
                        value={form.phone}
                        onChange={(e) => setForm({ ...form, phone: e.target.value })}
                        className="w-full px-4 py-3 rounded-xl bg-white/5 border border-white/10 text-white placeholder-white/30 text-sm focus:outline-none focus:border-indigo-400/50 focus:ring-1 focus:ring-indigo-400/30 transition-all"
                        placeholder="+91 XXXXX XXXXX"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-white/50 font-medium uppercase tracking-wider mb-2">Subject *</label>
                      <input
                        type="text"
                        required
                        value={form.subject}
                        onChange={(e) => setForm({ ...form, subject: e.target.value })}
                        className="w-full px-4 py-3 rounded-xl bg-white/5 border border-white/10 text-white placeholder-white/30 text-sm focus:outline-none focus:border-indigo-400/50 focus:ring-1 focus:ring-indigo-400/30 transition-all"
                        placeholder="How can we help?"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs text-white/50 font-medium uppercase tracking-wider mb-2">Message *</label>
                    <textarea
                      required
                      rows={5}
                      value={form.message}
                      onChange={(e) => setForm({ ...form, message: e.target.value })}
                      className="w-full px-4 py-3 rounded-xl bg-white/5 border border-white/10 text-white placeholder-white/30 text-sm focus:outline-none focus:border-indigo-400/50 focus:ring-1 focus:ring-indigo-400/30 transition-all resize-none"
                      placeholder="Tell us more..."
                    />
                  </div>
                  <Button
                    type="submit"
                    disabled={status === "sending"}
                    className="w-full bg-gradient-to-r from-orange-500 to-orange-600 hover:from-orange-600 hover:to-orange-700 text-white shadow-lg shadow-orange-500/25 py-6 text-base border-0 disabled:opacity-50"
                  >
                    {status === "sending" ? "Sending..." : "Send Message"}
                    <Send className="ml-2 w-4 h-4" />
                  </Button>
                </form>
              </div>
            </div>
          </div>
        </div>
      </section>

      <Footer />
    </div>
  )
}
