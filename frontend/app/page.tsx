"use client"

import React, { useEffect, useRef, useState } from "react"
import Link from "next/link"
import {
  ArrowRight, BarChart3, Bell, Bot, BrainCircuit, CheckCircle2, ChevronDown, Database, Download, FileText,
  Languages, MapPin, Mic, Radio, Route, Shield, ShieldCheck, Siren, Smartphone, Sparkles, Users,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import SiteHeader from "@/components/site/site-header"
import SiteFooter from "@/components/site/site-footer"
import { usePWAInstall } from "@/lib/use-pwa-install"

const FACTS = [
  { value: "49,333", label: "historical incidents analysed" },
  { value: "30", label: "city zones forecast hourly" },
  { value: "13", label: "Indian languages in the assistant" },
  { value: "24/7", label: "AI risk forecasts" },
]

const FEATURES = [
  { icon: BarChart3, title: "Hotspot analysis", desc: "Heatmaps of historical incidents and live zone risk show where attention is needed most.", tone: "text-red-500 bg-red-500/10" },
  { icon: BrainCircuit, title: "AI risk forecasts", desc: "An XGBoost model forecasts risk for every zone in 2-hour slots, including weekday and holiday effects.", tone: "text-violet-500 bg-violet-500/10" },
  { icon: Route, title: "Patrol planning", desc: "Generates optimised patrols for the riskiest zones and time slots, and can auto-assign officers.", tone: "text-primary bg-primary/10" },
  { icon: Siren, title: "Field app with SOS", desc: "Officers check in at checkpoints, share GPS location and raise an emergency alert in one tap.", tone: "text-orange-500 bg-orange-500/10" },
  { icon: FileText, title: "FIRs and complaints", desc: "File FIRs from the field with GPS, track investigations and resolve citizen complaints.", tone: "text-emerald-500 bg-emerald-500/10" },
  { icon: Bot, title: "Multilingual assistant", desc: "Ask questions by text or voice in 13 Indian languages. Built in, no third-party service.", tone: "text-sky-500 bg-sky-500/10" },
]

const STEPS = [
  { icon: Database, title: "Collect", desc: "Historical incidents, zone attributes such as lighting, CCTV and crowd levels, plus the calendar." },
  { icon: BrainCircuit, title: "Predict", desc: "The model scores expected severity and volume for each zone and hour of the day." },
  { icon: Bell, title: "Alert and plan", desc: "Command centres get risk levels, alerts and ready-made patrol plans." },
  { icon: ShieldCheck, title: "Respond", desc: "Patrol units follow optimised routes, check in, file FIRs and request backup." },
]

const LANGS = ["English", "हिन्दी", "বাংলা", "मराठी", "తెలుగు", "தமிழ்", "ગુજરાતી", "ಕನ್ನಡ", "മലയാളം", "ਪੰਜਾਬੀ", "ଓଡ଼ିଆ", "اردو", "অসমীয়া"]

function useReducedData() {
  const [reduced, setReduced] = useState(false)
  useEffect(() => {
    const motion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData
    setReduced(!!motion || !!saveData)
  }, [])
  return reduced
}

function Reveal({ children, className = "", delay = 0 }: { children: React.ReactNode; className?: string; delay?: number }) {
  const ref = useRef<HTMLDivElement>(null)
  const [shown, setShown] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el || typeof IntersectionObserver === "undefined") {
      setShown(true)
      return
    }
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) {
        setShown(true)
        io.disconnect()
      }
    }, { rootMargin: "0px 0px -10% 0px" })
    io.observe(el)
    return () => io.disconnect()
  }, [])
  return (
    <div
      ref={ref}
      style={{ transitionDelay: `${delay}ms` }}
      className={`transition-all duration-700 motion-reduce:transition-none ${shown ? "translate-y-0 opacity-100" : "translate-y-6 opacity-0"} ${className}`}
    >
      {children}
    </div>
  )
}

function SectionTitle({ eyebrow, title, desc }: { eyebrow: string; title: React.ReactNode; desc?: string }) {
  return (
    <div className="mx-auto mb-12 max-w-2xl text-center">
      <p className="mb-3 inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-primary">
        <Sparkles className="h-3.5 w-3.5" /> {eyebrow}
      </p>
      <h2 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">{title}</h2>
      {desc && <p className="mt-4 text-base text-muted-foreground sm:text-lg">{desc}</p>}
    </div>
  )
}

export default function LandingPage() {
  const reducedData = useReducedData()
  const { canPrompt, showIOSInstructions, installed, install } = usePWAInstall()

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteHeader overlay />

      {/* Hero */}
      <section className="relative isolate flex min-h-[92svh] items-center overflow-hidden bg-slate-950 pt-20">
        {reducedData ? (
          <img src="/media/hero-poster.jpg" alt="" className="absolute inset-0 -z-20 h-full w-full object-cover" />
        ) : (
          <video
            className="absolute inset-0 -z-20 h-full w-full object-cover"
            autoPlay
            muted
            loop
            playsInline
            preload="metadata"
            poster="/media/hero-poster.jpg"
            aria-hidden="true"
          >
            <source src="/media/hero-720p.mp4" type="video/mp4" />
          </video>
        )}
        <div className="absolute inset-0 -z-10 bg-gradient-to-b from-slate-950/80 via-slate-950/70 to-slate-950/95" />
        <div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_top_left,rgba(249,115,22,0.25),transparent_55%),radial-gradient(ellipse_at_bottom_right,rgba(99,102,241,0.3),transparent_55%)]" />

        <div className="mx-auto w-full max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="max-w-3xl">
            <p className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-4 py-1.5 text-xs font-medium text-white/90 backdrop-blur sm:text-sm">
              <Shield className="h-4 w-4 text-orange-400" /> AI-powered crowd and crime intelligence for India
            </p>
            <h1 className="text-4xl font-extrabold leading-[1.05] tracking-tight text-white sm:text-6xl lg:text-7xl">
              Predict. Prevent.
              <span className="block bg-gradient-to-r from-orange-400 via-amber-300 to-orange-500 bg-clip-text text-transparent">Protect.</span>
            </h1>
            <p className="mt-6 max-w-2xl text-lg leading-relaxed text-white/75 sm:text-xl">
              JanRakshAI forecasts crime hotspots, plans patrols and keeps command centres and field officers in sync, in the language they prefer.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Button asChild size="lg" className="h-12 bg-orange-500 px-7 text-base text-white shadow-xl shadow-orange-500/30 hover:bg-orange-600">
                <Link href="/login">Try the live demo <ArrowRight className="ml-2 h-5 w-5" /></Link>
              </Button>
              <Button
                size="lg"
                variant="outline"
                className="h-12 border-white/30 bg-white/5 px-7 text-base text-white backdrop-blur hover:bg-white/15 hover:text-white"
                onClick={() => document.getElementById("features")?.scrollIntoView({ behavior: "smooth" })}
              >
                Explore features <ChevronDown className="ml-2 h-5 w-5" />
              </Button>
            </div>
            <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-white/70">
              {["No API keys needed", "Works on any phone", "13 Indian languages"].map((t) => (
                <li key={t} className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-emerald-400" /> {t}</li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Facts */}
      <section className="relative z-10 -mt-12 px-4 sm:px-6 lg:px-8">
        <div className="mx-auto grid max-w-6xl grid-cols-2 gap-px overflow-hidden rounded-2xl border border-border bg-border shadow-xl lg:grid-cols-4">
          {FACTS.map((f) => (
            <div key={f.label} className="bg-card px-5 py-6 text-center">
              <p className="text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">{f.value}</p>
              <p className="mt-1 text-xs text-muted-foreground sm:text-sm">{f.label}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Features */}
      <section id="features" className="scroll-mt-20 px-4 py-20 sm:px-6 sm:py-28 lg:px-8">
        <div className="mx-auto max-w-7xl">
          <SectionTitle
            eyebrow="Core capabilities"
            title={<>Everything a modern police team needs</>}
            desc="From the command centre to the beat, one platform for prediction, planning and response."
          />
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f, i) => (
              <Reveal key={f.title} delay={i * 60}>
                <div className="group h-full rounded-2xl border border-border bg-card p-6 shadow-sm transition-all hover:-translate-y-1 hover:border-primary/30 hover:shadow-lg">
                  <span className={`flex h-12 w-12 items-center justify-center rounded-xl ${f.tone}`}>
                    <f.icon className="h-6 w-6" />
                  </span>
                  <h3 className="mt-5 text-lg font-semibold text-foreground">{f.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{f.desc}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section id="how-it-works" className="scroll-mt-20 bg-muted/40 px-4 py-20 sm:px-6 sm:py-28 lg:px-8">
        <div className="mx-auto max-w-7xl">
          <SectionTitle eyebrow="How it works" title="From data to the doorstep in four steps" />
          <ol className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((s, i) => (
              <Reveal key={s.title} delay={i * 80}>
                <li className="relative h-full rounded-2xl border border-border bg-card p-6">
                  <span className="absolute right-5 top-5 text-5xl font-black text-muted-foreground/10">{i + 1}</span>
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-lg shadow-primary/25">
                    <s.icon className="h-5 w-5" />
                  </span>
                  <h3 className="mt-5 text-lg font-semibold text-foreground">{s.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{s.desc}</p>
                </li>
              </Reveal>
            ))}
          </ol>
        </div>
      </section>

      {/* Roles */}
      <section className="px-4 py-20 sm:px-6 sm:py-28 lg:px-8">
        <div className="mx-auto max-w-7xl">
          <SectionTitle eyebrow="Built for two teams" title="Command centre and patrol unit, connected" />
          <div className="grid gap-6 lg:grid-cols-2">
            {[
              {
                icon: Radio, title: "Command centre", tone: "from-primary/15", accent: "text-primary",
                desc: "City-wide picture for decision makers and operations controllers.",
                items: ["Live risk dashboard and crime heatmap", "AI patrol generation and officer assignment", "FIR, complaint and alert management", "Officer accounts, roles and access"],
              },
              {
                icon: Smartphone, title: "Patrol unit", tone: "from-orange-500/15", accent: "text-orange-500",
                desc: "A mobile-first app for officers in the field.",
                items: ["Your patrol, route and checkpoints", "AI risk outlook for the next 6 hours", "Field FIR filing with GPS", "One-tap SOS and alerts"],
              },
            ].map((r) => (
              <Reveal key={r.title}>
                <div className={`h-full rounded-3xl border border-border bg-gradient-to-br ${r.tone} to-card p-8`}>
                  <span className={`flex h-12 w-12 items-center justify-center rounded-xl bg-card shadow ${r.accent}`}>
                    <r.icon className="h-6 w-6" />
                  </span>
                  <h3 className="mt-5 text-2xl font-bold text-foreground">{r.title}</h3>
                  <p className="mt-2 text-muted-foreground">{r.desc}</p>
                  <ul className="mt-6 space-y-3">
                    {r.items.map((it) => (
                      <li key={it} className="flex items-start gap-3 text-sm text-foreground">
                        <CheckCircle2 className={`mt-0.5 h-5 w-5 shrink-0 ${r.accent}`} /> {it}
                      </li>
                    ))}
                  </ul>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* Assistant */}
      <section className="bg-muted/40 px-4 py-20 sm:px-6 sm:py-28 lg:px-8">
        <div className="mx-auto grid max-w-7xl items-center gap-12 lg:grid-cols-2">
          <Reveal>
            <p className="mb-3 inline-flex items-center gap-2 rounded-full border border-sky-500/20 bg-sky-500/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-sky-600 dark:text-sky-400">
              <Languages className="h-3.5 w-3.5" /> Speaks India&apos;s languages
            </p>
            <h2 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">An assistant every officer and citizen can use</h2>
            <p className="mt-4 text-lg text-muted-foreground">
              Type or speak in your own language. Citizens get emergency numbers, safety tips and how to report a crime.
              Officers also get live answers about risky zones, alerts and their patrol.
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              {LANGS.map((l) => (
                <span key={l} dir="auto" className="rounded-full border border-border bg-card px-3 py-1 text-sm text-foreground">{l}</span>
              ))}
            </div>
            <p className="mt-6 flex items-center gap-2 text-sm text-muted-foreground">
              <Mic className="h-4 w-4 text-primary" /> Voice input and read-aloud on supported devices. Open it with the button at the bottom right.
            </p>
          </Reveal>
          <Reveal delay={100}>
            <div className="mx-auto w-full max-w-md rounded-3xl border border-border bg-card p-5 shadow-2xl">
              <div className="flex items-center gap-3 border-b border-border pb-4">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/15 text-primary"><Bot className="h-5 w-5" /></span>
                <div>
                  <p className="text-sm font-semibold text-foreground">JanRakshAI Assistant</p>
                  <p className="text-xs text-muted-foreground">हिन्दी · emergency 112</p>
                </div>
              </div>
              <div className="space-y-3 py-4 text-sm">
                <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-sm bg-primary px-3.5 py-2.5 text-primary-foreground">मुझे आपातकालीन नंबर चाहिए</p>
                <div className="w-fit max-w-[90%] rounded-2xl rounded-bl-sm bg-muted px-3.5 py-2.5 text-foreground">
                  <p className="font-medium">आपातकालीन हेल्पलाइन (पूरे भारत में):</p>
                  <p>112 – आपातकाल (पुलिस, अग्निशमन, एम्बुलेंस)</p>
                  <p>1091 – महिला हेल्पलाइन</p>
                  <p>1930 – साइबर अपराध</p>
                </div>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* Install */}
      <section className="px-4 py-20 sm:px-6 sm:py-24 lg:px-8">
        <Reveal>
          <div className="mx-auto flex max-w-5xl flex-col items-center gap-8 rounded-3xl border border-border bg-gradient-to-br from-primary/10 via-card to-orange-500/10 p-8 text-center sm:p-12 md:flex-row md:text-left">
            <img src="/icons/icon-512.png" alt="" className="h-24 w-24 rounded-3xl shadow-xl" />
            <div className="flex-1">
              <h2 className="text-2xl font-bold text-foreground sm:text-3xl">Install it like an app</h2>
              <p className="mt-2 text-muted-foreground">
                Add JanRakshAI to your phone, tablet or desktop. It opens full screen from your home screen, with no app store needed.
              </p>
            </div>
            {installed ? (
              <p className="flex items-center gap-2 font-medium text-emerald-600 dark:text-emerald-400"><CheckCircle2 className="h-5 w-5" /> Installed</p>
            ) : canPrompt ? (
              <Button size="lg" className="bg-orange-500 text-white hover:bg-orange-600" onClick={() => install()}>
                <Download className="mr-2 h-5 w-5" /> Install app
              </Button>
            ) : (
              <p className="max-w-xs text-sm text-muted-foreground">
                {showIOSInstructions
                  ? "In Safari, tap Share, then Add to Home Screen."
                  : "Use your browser menu and choose Install app or Add to Home screen."}
              </p>
            )}
          </div>
        </Reveal>
      </section>

      {/* Final CTA */}
      <section className="relative isolate overflow-hidden bg-slate-950 px-4 py-20 sm:px-6 lg:px-8">
        <div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_center,rgba(99,102,241,0.35),transparent_60%)]" />
        <div className="mx-auto max-w-3xl text-center">
          <MapPin className="mx-auto h-10 w-10 text-orange-400" />
          <h2 className="mt-4 text-3xl font-bold text-white sm:text-4xl">See it in action in under a minute</h2>
          <p className="mt-4 text-lg text-white/70">
            Sign in with a one-click demo account as a command centre administrator or a patrol officer.
          </p>
          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            <Button asChild size="lg" className="h-12 bg-orange-500 px-7 text-white hover:bg-orange-600">
              <Link href="/login">Open the demo <ArrowRight className="ml-2 h-5 w-5" /></Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="h-12 border-white/30 bg-transparent px-7 text-white hover:bg-white/10 hover:text-white">
              <Link href="/request"><Users className="mr-2 h-5 w-5" /> Request access</Link>
            </Button>
          </div>
        </div>
      </section>

      <SiteFooter />
    </div>
  )
}
