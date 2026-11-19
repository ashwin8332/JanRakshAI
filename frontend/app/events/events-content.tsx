"use client"

import {
  ArrowRight, Award, BarChart3, BookOpen, CalendarDays, CalendarX2, Clock, GraduationCap, Handshake, MapPin, Mic2,
  Radio, Users, Video, type LucideIcon,
} from "lucide-react"
import { VStack, HStack } from "@astryxdesign/core/Stack"
import { Card } from "@astryxdesign/core/Card"
import { Heading, Text } from "@astryxdesign/core/Text"
import { Button } from "@astryxdesign/core/Button"
import { Icon } from "@astryxdesign/core/Icon"
import { Token } from "@astryxdesign/core/Token"
import { List, ListItem } from "@astryxdesign/core/List"
import SiteHeader from "@/components/site/site-header"
import SiteFooter from "@/components/site/site-footer"
import PageHero from "@/components/site/page-hero"
import { EmptyState } from "@/components/page-states"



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
    <Card variant="muted" padding={2} width={64}>
      <VStack gap={0} hAlign="center">
        <Text type="supporting" size="2xs" weight="semibold">{d.toLocaleDateString("en-IN", { month: "short", timeZone: "Asia/Kolkata" }).toUpperCase()}</Text>
        <Heading level={3}>{d.toLocaleDateString("en-IN", { day: "numeric", timeZone: "Asia/Kolkata" })}</Heading>
      </VStack>
    </Card>
  )
}

export default function EventsContent() {
  const today = todayIST()
  const upcoming = EVENTS.filter((e) => (e.end ?? e.start) >= today).sort((a, b) => a.start.localeCompare(b.start))
  const past = EVENTS.filter((e) => (e.end ?? e.start) < today).sort((a, b) => b.start.localeCompare(a.start))

  return (
    <VStack gap={0} className="min-h-dvh bg-body">
      <SiteHeader />
      <PageHero
        icon={CalendarDays}
        eyebrow="Events and programmes"
        title="Building safer cities together"
        description="Summits, demos, workshops and officer training on AI for public safety."
      />
      <VStack gap={10} className="mx-auto w-full max-w-4xl px-4 py-14 sm:px-6 lg:px-8">
        <VStack gap={4}>
          <Heading level={2}>Upcoming</Heading>
          {upcoming.length === 0 ? (
            <Card>
              <EmptyState
                icon={CalendarX2}
                title="No upcoming events announced"
                description="New dates are published here once confirmed. Want a demo or training for your team?"
                action={<Button label="Request a session" variant="primary" href="/contact?subject=Request%20a%20demo%20or%20training%20session" />}
              />
            </Card>
          ) : (
            upcoming.map((e) => (
              <Card key={e.title}>
                <HStack gap={4} vAlign="start">
                  <DateBadge iso={e.start} />
                  <VStack gap={2}>
                    <HStack gap={2} vAlign="center" wrap="wrap">
                      <Heading level={3}>{e.title}</Heading>
                      <Token label={e.category} size="sm" />
                    </HStack>
                    {e.description && <Text type="body" color="secondary">{e.description}</Text>}
                    <HStack gap={4} wrap="wrap">
                      <HStack gap={1} vAlign="center"><Icon icon={CalendarDays} size="xsm" color="secondary" /><Text type="supporting">{formatDate(e)}</Text></HStack>
                      {e.time && <HStack gap={1} vAlign="center"><Icon icon={Clock} size="xsm" color="secondary" /><Text type="supporting">{e.time}</Text></HStack>}
                      {e.location && <HStack gap={1} vAlign="center"><Icon icon={MapPin} size="xsm" color="secondary" /><Text type="supporting">{e.location}</Text></HStack>}
                      <HStack gap={1} vAlign="center"><Icon icon={Users} size="xsm" color="secondary" /><Text type="supporting">{e.attendees} expected</Text></HStack>
                    </HStack>
                    <HStack>
                      <Button label="Register interest" variant="secondary" size="sm" href={`/contact?subject=${encodeURIComponent(`Event: ${e.title}`)}`} endContent={<Icon icon={ArrowRight} size="sm" />} />
                    </HStack>
                  </VStack>
                </HStack>
              </Card>
            ))
          )}
        </VStack>

        {past.length > 0 && (
          <VStack gap={4}>
            <Heading level={2}>Past highlights</Heading>
            <Card>
              <List hasDividers edge="flush">
                {past.map((e) => (
                  <ListItem
                    key={e.title}
                    startContent={<Icon icon={e.icon} size="sm" color="secondary" />}
                    label={e.title}
                    description={`${formatDate(e)} · ${e.attendees} attended`}
                    endContent={<Token label={e.category} size="sm" />}
                  />
                ))}
              </List>
            </Card>
          </VStack>
        )}
      </VStack>
      <SiteFooter />
    </VStack>
  )
}
