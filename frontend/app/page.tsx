"use client"

import React, { useEffect, useState } from "react"
import {
  ArrowRight, BarChart3, Bot, BrainCircuit, Database, Download, FileText, Languages, MapPin, Route, ShieldCheck, Siren, Smartphone, Users,
} from "lucide-react"
import { VStack, HStack } from "@astryxdesign/core/Stack"
import { Grid, GridSpan } from "@astryxdesign/core/Grid"
import { Card } from "@astryxdesign/core/Card"
import { Heading, Text } from "@astryxdesign/core/Text"
import { Button } from "@astryxdesign/core/Button"
import { Icon } from "@astryxdesign/core/Icon"
import { Token } from "@astryxdesign/core/Token"
import { List, ListItem } from "@astryxdesign/core/List"
import { Theme } from "@astryxdesign/core/theme"
import { themes, defaultThemeSlug } from "../astryx-themes"
import SiteHeader from "@/components/site/site-header"
import { HourExplorer } from "@/components/site/hour-explorer"
import { DEMO_DAY, DEMO_FORECAST, DEMO_ZONE } from "@/lib/demo-forecast"
import SiteFooter from "@/components/site/site-footer"
import { DriverList, LevelToken } from "@/components/page-states"
import { usePWAInstall } from "@/lib/use-pwa-install"

const FACTS = [
  { value: "49,333", label: "past incidents the model learned from" },
  { value: "30", label: "zones forecast hour by hour" },
  { value: "13", label: "Indian languages in the assistant" },
  { value: "0", label: "external API keys needed" },
]

const FEATURES = [
  { icon: BarChart3, title: "Hotspots with reasons", desc: "Every zone's risk this hour, the evidence behind it, and the street clusters where past incidents happened." },
  { icon: BrainCircuit, title: "Hourly risk forecasts", desc: "An XGBoost model scores each zone for every hour, using the day, month, holidays, likely crime types, lighting and CCTV." },
  { icon: Route, title: "Patrol plans that explain themselves", desc: "One patrol per two-hour window, stops placed on real incident clusters, and a stated reason for every zone and officer count." },
  { icon: Users, title: "Crowd estimates you can correct", desc: "Typical-day footfall, planned events and officers' field reports, measured against each zone's real capacity." },
  { icon: Siren, title: "Field app with SOS", desc: "Officers see the next stop and why it matters, check in, share location, file FIRs with photos, record on the body camera." },
  { icon: Bot, title: "Assistant in 13 languages", desc: "Shift briefings, coverage gaps and zone summaries from live data, answered in the officer's own language." },
]

const STEPS = [
  { icon: Database, title: "Learn", desc: "Two years of incidents with time, place and type, plus each zone's lighting, CCTV, crowding and police presence." },
  { icon: BrainCircuit, title: "Forecast", desc: "For every zone and hour: how many incidents usually happen, which kinds, how serious, and how the day and season shift that." },
  { icon: Route, title: "Plan", desc: "The riskiest windows get patrols, with stops on the clusters where incidents actually happen and a reason for each." },
  { icon: ShieldCheck, title: "Respond and correct", desc: "Officers check in, report crowds and file FIRs. Field reports override the model where it is wrong." },
]


const GREETINGS = [
  { word: "Namaste", lang: "English" }, { word: "नमस्ते", lang: "हिन्दी" }, { word: "নমস্কার", lang: "বাংলা" }, { word: "नमस्कार", lang: "मराठी" },
  { word: "నమస్కారం", lang: "తెలుగు" }, { word: "வணக்கம்", lang: "தமிழ்" }, { word: "નમસ્તે", lang: "ગુજરાતી" }, { word: "ನಮಸ್ಕಾರ", lang: "ಕನ್ನಡ" },
  { word: "നമസ്കാരം", lang: "മലയാളം" }, { word: "ਸਤ ਸ੍ਰੀ ਅਕਾਲ", lang: "ਪੰਜਾਬੀ" }, { word: "ନମସ୍କାର", lang: "ଓଡ଼ିଆ" }, { word: "آداب", lang: "اردو" },
  { word: "নমস্কাৰ", lang: "অসমীয়া" },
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

function Section({ id, title, desc, children, muted }: { id?: string; title: string; desc?: string; children: React.ReactNode; muted?: boolean }) {
  return (
    <VStack as="section" id={id} gap={8} className={`px-4 py-16 sm:px-6 sm:py-20 lg:px-8 ${muted ? "bg-surface" : ""}`}>
      <VStack gap={3} hAlign="center" className="mx-auto max-w-2xl text-center">
        <Heading level={2} type="display-3" justify="center">{title}</Heading>
        {desc && <Text type="large" color="secondary" justify="center">{desc}</Text>}
      </VStack>
      <VStack gap={6} className="mx-auto w-full max-w-6xl">{children}</VStack>
    </VStack>
  )
}

export default function LandingPage() {
  const reducedData = useReducedData()
  const { canPrompt, showIOSInstructions, installed, install } = usePWAInstall()

  return (
    <VStack gap={0} className="min-h-dvh bg-body">
      <SiteHeader />

      <Theme theme={themes[defaultThemeSlug]} mode="dark">
      <VStack as="section" gap={0} vAlign="center" className="relative isolate min-h-[82svh] overflow-hidden bg-black">
        {reducedData ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src="/media/hero-poster.jpg" alt="" aria-hidden="true" className="absolute inset-0 -z-20 h-full w-full object-cover" />
        ) : (
          <video className="absolute inset-0 -z-20 h-full w-full object-cover" autoPlay muted loop playsInline preload="metadata" poster="/media/hero-poster.jpg" aria-hidden="true">
            <source src="/media/hero-720p.mp4" type="video/mp4" />
          </video>
        )}
        {/* Neutral scrim so the text stays readable over any frame of the video */}
        <VStack aria-hidden="true" className="absolute inset-0 -z-10 bg-black/65" />
        <Grid columns={1} gap={10} align="center" className="mx-auto w-full max-w-7xl px-4 py-20 text-white sm:px-6 lg:grid-cols-5 lg:px-8">
          <GridSpan className="lg:col-span-3">
          <VStack gap={6} className="max-w-3xl">
            <HStack><Token label="Built for Indian police and city teams" icon={<Icon icon={ShieldCheck} size="xsm" />} /></HStack>
            <Heading level={1} type="display-1" color="inherit" textWrap="balance">Know where to patrol, and why.</Heading>
            <Text type="large" color="inherit" textWrap="pretty" className="opacity-90">
              JanRakshAI forecasts crime risk for every zone, hour by hour, plans patrols around it and explains each number with the
              evidence behind it, so command centres and officers can check the reasoning instead of trusting a black box.
            </Text>
            <HStack gap={3} wrap="wrap">
              <Button label="Try the live demo" variant="primary" size="lg" href="/login" endContent={<Icon icon={ArrowRight} size="sm" />} />
              <Button label="Request access" variant="secondary" size="lg" href="/request" />
            </HStack>
            <Text type="supporting" color="inherit" className="opacity-80">Demo accounts sign in with one click. No API keys or paid services are needed to run it.</Text>
          </VStack>
          </GridSpan>
          <GridSpan className="lg:col-span-2">
            <Card elevation="high" className="backdrop-blur-md">
              <VStack gap={3}>
                <HStack gap={2} hAlign="between" vAlign="center" wrap="wrap">
                  <Text type="supporting">Forecast · {DEMO_ZONE} · {DEMO_DAY} 02:00</Text>
                  <LevelToken level={DEMO_FORECAST[2].l} suffix={`${Math.round(DEMO_FORECAST[2].r * 100)}%`} />
                </HStack>
                <Heading level={3}>Send three officers before 02:00</Heading>
                <DriverList dense max={3} drivers={DEMO_FORECAST[2].why.map((w, i) => ({ key: String(i), label: i === 0 ? "Because" : "And", detail: w, effect: "up" as const }))} />
                <Text type="supporting">First stop: a cluster of 182 past thefts. Every plan explains itself like this.</Text>
              </VStack>
            </Card>
          </GridSpan>
        </Grid>
      </VStack>
      </Theme>

      <Grid columns={{ minWidth: 160, repeat: "fit" }} gap={4} className="mx-auto w-full max-w-6xl px-4 pt-10 pb-6 sm:px-6 lg:px-8">
        {FACTS.map((f) => (
          <Card key={f.label}>
            <VStack gap={1}>
              <Heading level={2}>{f.value}</Heading>
              <Text type="supporting">{f.label}</Text>
            </VStack>
          </Card>
        ))}
      </Grid>

      <Section id="example" title="Every number comes with its reasons" desc="Drag through a real day for one zone. The score, the reasons and the likely crime change hour by hour.">
        <HourExplorer />
      </Section>

      <VStack gap={0} className="jr-marquee overflow-hidden border-y border-border bg-surface py-4" aria-label="Greetings in 13 Indian languages">
        <HStack gap={10} className="jr-marquee-track w-max">
          {[...GREETINGS, ...GREETINGS].map((g, i) => (
            <HStack key={i} gap={2} vAlign="center" aria-hidden={i >= GREETINGS.length ? true : undefined}>
              <Text type="label" size="xl">{g.word}</Text>
              <Text type="supporting">{g.lang}</Text>
            </HStack>
          ))}
        </HStack>
      </VStack>

      <Section id="features" title="What it does" muted>
        <Grid columns={{ minWidth: 280, repeat: "fit" }} gap={4}>
          {FEATURES.map((f) => (
            <Card key={f.title}>
              <VStack gap={3}>
                <Icon icon={f.icon} size="md" color="accent" />
                <Heading level={4}>{f.title}</Heading>
                <Text type="body" color="secondary">{f.desc}</Text>
              </VStack>
            </Card>
          ))}
        </Grid>
      </Section>

      <Section id="how-it-works" title="How it works">
        <Grid columns={{ minWidth: 220, repeat: "fit" }} gap={4}>
          {STEPS.map((s, i) => (
            <VStack key={s.title} gap={2}>
              <HStack gap={2} vAlign="center">
                <Token label={String(i + 1)} size="sm" />
                <Icon icon={s.icon} size="sm" color="secondary" />
                <Heading level={4}>{s.title}</Heading>
              </HStack>
              <Text type="body" color="secondary">{s.desc}</Text>
            </VStack>
          ))}
        </Grid>
      </Section>

      <Section title="Two apps, one picture" muted>
        <Grid columns={{ minWidth: 300, repeat: "fit" }} gap={4}>
          <Card>
            <VStack gap={3}>
              <HStack gap={2} vAlign="center"><Icon icon={MapPin} size="md" color="accent" /><Heading level={3}>Command centre</Heading></HStack>
              <List listStyle="disc" density="compact" edge="flush">
                <ListItem label="Next four hours: riskiest zones, why, and which have no patrol" />
                <ListItem label="Day plan with routes, stops and officer counts" />
                <ListItem label="Live patrol positions, body-cam status and messaging" />
                <ListItem label="FIRs, complaints, alerts, officers and crowd events" />
              </List>
            </VStack>
          </Card>
          <Card>
            <VStack gap={3}>
              <HStack gap={2} vAlign="center"><Icon icon={Smartphone} size="md" color="accent" /><Heading level={3}>Patrol app</Heading></HStack>
              <List listStyle="disc" density="compact" edge="flush">
                <ListItem label="Next stop with the evidence for going there" />
                <ListItem label="One-tap SOS, check-in and location sharing" />
                <ListItem label="Field FIRs with GPS and photos" />
                <ListItem label="Body camera that records on the phone" />
              </List>
            </VStack>
          </Card>
        </Grid>
      </Section>

      <Section title="Speaks the officer's language" desc="The assistant detects the script you type in and answers in the same language, from live data.">
        <HStack gap={2} wrap="wrap" hAlign="center">
          {LANGS.map((l) => <Token key={l} label={l} icon={<Icon icon={Languages} size="xsm" />} />)}
        </HStack>
      </Section>

      <Section title="Install it like an app" desc="Works on phones, tablets and desktops, and opens straight to your screen." muted>
        <HStack hAlign="center">
          {installed ? (
            <Text type="body">Installed on this device.</Text>
          ) : canPrompt ? (
            <Button label="Install JanRakshAI" variant="primary" size="lg" icon={<Icon icon={Download} size="sm" />} onClick={() => install()} />
          ) : showIOSInstructions ? (
            <Text type="body">On iPhone or iPad: tap Share, then Add to Home Screen.</Text>
          ) : (
            <Text type="body">Use your browser menu and choose Install app or Add to Home screen.</Text>
          )}
        </HStack>
      </Section>

      <Section title="See it with the demo data" desc="Sign in as the command centre or as a patrol officer.">
        <HStack gap={3} hAlign="center" wrap="wrap">
          <Button label="Open the demo" variant="primary" size="lg" href="/login" icon={<Icon icon={FileText} size="sm" />} />
          <Button label="Talk to us" variant="secondary" size="lg" href="/contact" />
        </HStack>
      </Section>

      <SiteFooter />
    </VStack>
  )
}
