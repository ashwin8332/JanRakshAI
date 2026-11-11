import Link from "next/link"
import type { Metadata } from "next"
import { ArrowRight, BarChart3, BrainCircuit, Eye, Globe, Languages, Lock, Shield, Users, Zap } from "lucide-react"
import { Button } from "@/components/ui/button"
import SiteHeader from "@/components/site/site-header"
import SiteFooter from "@/components/site/site-footer"
import PageHero, { Highlight } from "@/components/site/page-hero"

export const metadata: Metadata = {
  title: "About",
  description: "JanRakshAI is an AI-powered predictive policing and public-safety platform built for Indian cities.",
}

const FACTS = [
  { num: "30", label: "City zones monitored" },
  { num: "49K+", label: "Incidents in the training data" },
  { num: "13", label: "Languages in the assistant" },
  { num: "24/7", label: "Hourly AI forecasts" },
]

const VALUES = [
  { icon: Eye, title: "Transparency", desc: "Open analytics and reporting that build trust between police and communities." },
  { icon: Lock, title: "Privacy first", desc: "Personal data stays on your servers and is visible only to authorised administrators." },
  { icon: Zap, title: "Speed", desc: "Forecasts and alerts in well under a second, so teams can act while it matters." },
  { icon: Globe, title: "Scalability", desc: "Designed to grow from a single neighbourhood to a metropolitan city." },
]

const PROCESS = [
  { icon: BarChart3, title: "Data collection", desc: "Historical crime records, zone attributes such as lighting, CCTV coverage and crowd levels, plus the calendar and holidays." },
  { icon: BrainCircuit, title: "AI analysis", desc: "An XGBoost model trained on spatial and temporal patterns estimates expected severity and volume for every zone and hour." },
  { icon: Zap, title: "Predictive alerts", desc: "Risk levels, alerts and recommended patrol routes are generated for zone commanders." },
  { icon: Users, title: "Smart response", desc: "Officers receive optimised patrols, live zone intelligence and one-tap emergency alerts on their phones." },
]

const TEAM = [
  { name: "Ashwin Deshmukh", role: "Lead Developer", desc: "Full-stack engineer passionate about AI-driven solutions for urban safety." },
  { name: "Priya Sharma", role: "ML Engineer", desc: "Specialises in predictive modelling and spatial-temporal crime analysis." },
  { name: "Rohit Patil", role: "Frontend Lead", desc: "Expert in crafting intuitive dashboards and real-time data visualisations." },
  { name: "Meera Nair", role: "Data Analyst", desc: "Transforms raw crime data into actionable intelligence for law enforcement." },
]

const initials = (name: string) => name.split(" ").map((p) => p[0]).join("").slice(0, 2)

export default function AboutPage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteHeader />
      <PageHero
        icon={Shield}
        eyebrow="About JanRakshAI"
        title={<>AI-powered <Highlight>public safety</Highlight> intelligence</>}
        description="JanRakshAI is a predictive policing and urban safety platform that uses machine learning, real-time analytics and crowd forecasting to help keep communities safe."
      />

      {/* Mission */}
      <section className="px-4 py-20 sm:px-6 lg:px-8">
        <div className="mx-auto grid max-w-6xl items-center gap-12 lg:grid-cols-2">
          <div>
            <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">Our <Highlight>mission</Highlight></h2>
            <p className="mt-6 text-lg leading-relaxed text-muted-foreground">
              We believe technology should help law enforcement be proactive rather than reactive. JanRakshAI combines
              artificial intelligence with real-world policing to predict, prevent and respond to threats before they escalate.
            </p>
            <p className="mt-4 leading-relaxed text-muted-foreground">
              Built for cities like Mumbai, the platform analyses historical crime data, crowd patterns and environmental
              factors to produce actionable intelligence for patrol officers, station heads and administrators.
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              {["Predictive analytics", "Real-time monitoring", "Crowd intelligence", "Smart patrols"].map((t) => (
                <span key={t} className="rounded-full border border-primary/20 bg-primary/10 px-3 py-1 text-sm font-medium text-primary">{t}</span>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            {FACTS.map((s) => (
              <div key={s.label} className="rounded-2xl border border-border bg-card p-6 text-center shadow-sm">
                <p className="text-4xl font-extrabold tracking-tight text-foreground">{s.num}</p>
                <p className="mt-2 text-sm text-muted-foreground">{s.label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Values */}
      <section className="bg-muted/40 px-4 py-20 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-6xl">
          <div className="mx-auto mb-12 max-w-2xl text-center">
            <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">Core <Highlight>values</Highlight></h2>
            <p className="mt-4 text-muted-foreground">The principles behind every part of the platform</p>
          </div>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {VALUES.map((v) => (
              <div key={v.title} className="rounded-2xl border border-border bg-card p-6 transition-all hover:-translate-y-1 hover:shadow-lg">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary"><v.icon className="h-5 w-5" /></span>
                <h3 className="mt-4 font-semibold">{v.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{v.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Process */}
      <section className="px-4 py-20 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-6xl">
          <h2 className="mb-12 text-center text-3xl font-bold tracking-tight sm:text-4xl">How it <Highlight>works</Highlight></h2>
          <ol className="relative grid gap-6 md:grid-cols-2">
            {PROCESS.map((s, i) => (
              <li key={s.title} className="flex gap-5 rounded-2xl border border-border bg-card p-6">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-indigo-700 text-lg font-bold text-white shadow-lg shadow-primary/25">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <div>
                  <h3 className="flex items-center gap-2 font-semibold"><s.icon className="h-4 w-4 text-primary" /> {s.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{s.desc}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Team */}
      <section className="bg-muted/40 px-4 py-20 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-6xl">
          <div className="mx-auto mb-12 max-w-2xl text-center">
            <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">Our <Highlight>team</Highlight></h2>
            <p className="mt-4 text-muted-foreground">The people behind JanRakshAI</p>
          </div>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {TEAM.map((m) => (
              <div key={m.name} className="rounded-2xl border border-border bg-card p-6 text-center">
                <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-orange-400 to-orange-600 text-xl font-bold text-white shadow-lg shadow-orange-500/25">
                  {initials(m.name)}
                </span>
                <h3 className="mt-4 font-semibold">{m.name}</h3>
                <p className="text-sm font-medium text-primary">{m.role}</p>
                <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{m.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="px-4 py-20 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-4xl rounded-3xl border border-border bg-gradient-to-br from-primary/10 via-card to-orange-500/10 p-10 text-center">
          <Languages className="mx-auto h-10 w-10 text-primary" />
          <h2 className="mt-4 text-3xl font-bold tracking-tight">Ready to transform <Highlight>public safety</Highlight>?</h2>
          <p className="mx-auto mt-4 max-w-xl text-muted-foreground">
            Join law enforcement teams using AI-powered intelligence to protect their communities.
          </p>
          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            <Button asChild size="lg" className="bg-orange-500 text-white hover:bg-orange-600">
              <Link href="/request">Request access <ArrowRight className="ml-2 h-4 w-4" /></Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="/contact">Contact us</Link>
            </Button>
          </div>
        </div>
      </section>

      <SiteFooter />
    </div>
  )
}
