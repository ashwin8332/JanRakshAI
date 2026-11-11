import Link from "next/link"
import type { Metadata } from "next"
import {
  ArrowRight, Award, BarChart3, BookOpen, CalendarDays, CalendarX2, Clock, GraduationCap, Handshake, MapPin, Mic2,
  Radio, Users, Video, type LucideIcon,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import SiteHeader from "@/components/site/site-header"
import SiteFooter from "@/components/site/site-footer"
import PageHero, { Highlight } from "@/components/site/page-hero"

export const metadata: Metadata = {
  title: "Events",
  description: "Summits, demos, workshops and training programmes from JanRakshAI.",
}

// Re-evaluate hourly so events move from "upcoming" to "past" on their own
export const revalidate = 3600

interface SafetyEvent {
  title: string
  start: string // ISO date (IST)
  end?: string
  time?: string
  location?: string
  /** Only the month is known */
  monthOnly?: boolean
  description?: string
  category: string
  attendees: number
  icon: LucideIcon
}

const EVENTS: SafetyEvent[] = [
  { title: "Smart Policing Summit 2026", start: "2026-03-15", time: "10:00 AM – 5:00 PM", location: "Bombay Exhibition Centre, Mumbai", description: "Annual summit bringing together technology leaders and law enforcement to discuss AI-driven public safety innovations.", category: "Conference", attendees: 450, icon: Mic2 },
  { title: "JanRakshAI Platform Demo Day", start: "2026-03-28", time: "2:00 PM – 4:00 PM", location: "Online (live stream)", description: "Live demonstration of the platform, including the crowd density module and real-time patrol tracking.", category: "Demo", attendees: 1200, icon: Video },
  { title: "Community Safety Workshop – Dharavi", start: "2026-04-05", time: "9:00 AM – 12:00 PM", location: "Dharavi Community Hall, Mumbai", description: "Hands-on workshop for residents on public reporting features and safety best practices.", category: "Workshop", attendees: 120, icon: Users },
  { title: "AI in Law Enforcement – Policy Roundtable", start: "2026-04-18", time: "11:00 AM – 3:00 PM", location: "Maharashtra Police Headquarters, Mumbai", description: "Closed-door discussion with senior IPS officers on ethical AI deployment in Indian police forces.", category: "Roundtable", attendees: 60, icon: Handshake },
  { title: "Hackathon: Crime Analytics Challenge", start: "2026-05-10", end: "2026-05-11", time: "All day", location: "IIT Bombay, Powai", description: "48-hour hackathon for students and developers building new solutions with crime datasets.", category: "Hackathon", attendees: 300, icon: BarChart3 },
  { title: "Officer Training: Predictive Patrol Tools", start: "2026-05-22", time: "8:00 AM – 2:00 PM", location: "Mumbai Police Training Academy", description: "Certified training on the patrol app, checkpoints, field FIRs and emergency alerts.", category: "Training", attendees: 80, icon: GraduationCap },
  { title: "National Police Modernisation Conclave 2025", start: "2025-11-01", monthOnly: true, category: "Conference", attendees: 600, icon: Award },
  { title: "JanRakshAI Beta Launch – Press Briefing", start: "2025-09-01", monthOnly: true, category: "Launch", attendees: 200, icon: Radio },
  { title: "Data for Safety: A CSC Workshop", start: "2025-07-01", monthOnly: true, category: "Workshop", attendees: 95, icon: BarChart3 },
  { title: "Ethics of Predictive Policing – Academic Panel", start: "2025-04-01", monthOnly: true, category: "Panel", attendees: 140, icon: BookOpen },
]

function todayIST() {
  return new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10)
}

function formatDate(e: SafetyEvent) {
  if (e.monthOnly) {
    return new Date(`${e.start}T00:00:00+05:30`).toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "Asia/Kolkata" })
  }
  const fmt = (d: string) => new Date(`${d}T00:00:00+05:30`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" })
  return e.end ? `${fmt(e.start)} – ${fmt(e.end)}` : fmt(e.start)
}

function DateBadge({ iso }: { iso: string }) {
  const d = new Date(`${iso}T00:00:00+05:30`)
  return (
    <span className="flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-2xl border border-border bg-background text-center shadow-sm">
      <span className="text-[11px] font-semibold uppercase text-orange-500">{d.toLocaleDateString("en-IN", { month: "short", timeZone: "Asia/Kolkata" })}</span>
      <span className="text-2xl font-bold leading-none text-foreground">{d.toLocaleDateString("en-IN", { day: "numeric", timeZone: "Asia/Kolkata" })}</span>
    </span>
  )
}

export default function EventsPage() {
  const today = todayIST()
  const upcoming = EVENTS.filter((e) => (e.end ?? e.start) >= today).sort((a, b) => a.start.localeCompare(b.start))
  const past = EVENTS.filter((e) => (e.end ?? e.start) < today).sort((a, b) => b.start.localeCompare(a.start))

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteHeader />
      <PageHero
        icon={CalendarDays}
        eyebrow="Events and programmes"
        title={<>Building <Highlight>safer cities</Highlight> together</>}
        description="Summits, live demos, community workshops and officer training on AI for public safety."
      />

      {/* Upcoming */}
      <section className="px-4 py-16 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-6xl">
          <h2 className="mb-8 text-2xl font-bold tracking-tight sm:text-3xl">Upcoming events</h2>
          {upcoming.length === 0 ? (
            <div className="flex flex-col items-center gap-3 rounded-3xl border border-dashed border-border bg-muted/30 px-6 py-14 text-center">
              <CalendarX2 className="h-10 w-10 text-muted-foreground" />
              <p className="text-lg font-semibold">No upcoming events announced right now</p>
              <p className="max-w-md text-sm text-muted-foreground">
                New dates are published here as they are confirmed. Want a demo or training for your team? Get in touch.
              </p>
              <Button asChild className="mt-2 bg-orange-500 text-white hover:bg-orange-600">
                <Link href="/contact?subject=Event%20or%20training%20request">Request a session <ArrowRight className="ml-2 h-4 w-4" /></Link>
              </Button>
            </div>
          ) : (
            <div className="grid gap-5 md:grid-cols-2">
              {upcoming.map((e) => (
                <article key={e.title} className="flex gap-5 rounded-2xl border border-border bg-card p-6 transition-all hover:-translate-y-1 hover:shadow-lg">
                  <DateBadge iso={e.start} />
                  <div className="min-w-0">
                    <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary">{e.category}</span>
                    <h3 className="mt-2 text-lg font-semibold">{e.title}</h3>
                    {e.description && <p className="mt-2 text-sm text-muted-foreground">{e.description}</p>}
                    <ul className="mt-3 space-y-1 text-sm text-muted-foreground">
                      <li className="flex items-center gap-2"><CalendarDays className="h-4 w-4" /> {formatDate(e)}</li>
                      {e.time && <li className="flex items-center gap-2"><Clock className="h-4 w-4" /> {e.time} IST</li>}
                      {e.location && <li className="flex items-center gap-2"><MapPin className="h-4 w-4" /> {e.location}</li>}
                    </ul>
                    <Button asChild size="sm" className="mt-4 bg-orange-500 text-white hover:bg-orange-600">
                      <Link href={`/contact?subject=${encodeURIComponent(`Registration: ${e.title}`)}`}>Register interest</Link>
                    </Button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Past */}
      <section className="bg-muted/40 px-4 py-16 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-6xl">
          <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">Past highlights</h2>
          <p className="mt-2 text-muted-foreground">Events we organised and took part in.</p>
          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {past.map((e) => (
              <article key={e.title} className="flex flex-col rounded-2xl border border-border bg-card p-6">
                <div className="flex items-center justify-between">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary"><e.icon className="h-5 w-5" /></span>
                  <span className="rounded-full border border-border px-2.5 py-0.5 text-xs text-muted-foreground">{e.category}</span>
                </div>
                <h3 className="mt-4 font-semibold leading-snug">{e.title}</h3>
                {e.description && <p className="mt-2 line-clamp-3 text-sm text-muted-foreground">{e.description}</p>}
                <div className="mt-auto flex flex-wrap gap-x-4 gap-y-1 pt-4 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1"><CalendarDays className="h-3.5 w-3.5" /> {formatDate(e)}</span>
                  {e.location && <span className="flex items-center gap-1"><MapPin className="h-3.5 w-3.5" /> {e.location}</span>}
                  <span className="flex items-center gap-1"><Users className="h-3.5 w-3.5" /> {e.attendees.toLocaleString("en-IN")} attendees</span>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Host */}
      <section className="px-4 py-20 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-4xl rounded-3xl border border-border bg-gradient-to-br from-orange-500/10 via-card to-primary/10 p-10 text-center">
          <Handshake className="mx-auto h-10 w-10 text-orange-500" />
          <h2 className="mt-4 text-3xl font-bold tracking-tight">Want to host or co-organise an event?</h2>
          <p className="mx-auto mt-4 max-w-xl text-muted-foreground">
            Partner with JanRakshAI on a safety workshop, officer training or technology demo in your city.
          </p>
          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            <Button asChild size="lg" className="bg-orange-500 text-white hover:bg-orange-600">
              <Link href="/contact?subject=Partnership%20enquiry">Get in touch <ArrowRight className="ml-2 h-4 w-4" /></Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="/request">Request platform access</Link>
            </Button>
          </div>
        </div>
      </section>

      <SiteFooter />
    </div>
  )
}
