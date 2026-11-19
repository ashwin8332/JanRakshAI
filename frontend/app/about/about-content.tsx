"use client"

import { BarChart3, BrainCircuit, Eye, Lock, Pencil, Route, Shield, Wallet } from "lucide-react"
import { VStack, HStack } from "@astryxdesign/core/Stack"
import { Grid } from "@astryxdesign/core/Grid"
import { Card } from "@astryxdesign/core/Card"
import { Heading, Text } from "@astryxdesign/core/Text"
import { Button } from "@astryxdesign/core/Button"
import { Icon } from "@astryxdesign/core/Icon"
import { Avatar } from "@astryxdesign/core/Avatar"
import { Token } from "@astryxdesign/core/Token"
import SiteHeader from "@/components/site/site-header"
import SiteFooter from "@/components/site/site-footer"
import PageHero from "@/components/site/page-hero"


const FACTS = [
  { num: "30", label: "zones monitored" },
  { num: "49,333", label: "incidents in the training data" },
  { num: "13", label: "languages in the assistant" },
  { num: "0", label: "paid services required" },
]

const VALUES = [
  { icon: Eye, title: "Explainable", desc: "Every risk score, patrol plan and crowd figure lists the evidence behind it, so officers can check it." },
  { icon: Pencil, title: "Correctable", desc: "Officers' field reports override the model, and administrators add the events the model cannot know about." },
  { icon: Lock, title: "Private", desc: "Data stays in your own database. Complainant details are visible only to signed-in staff." },
  { icon: Wallet, title: "Free to run", desc: "No API keys or paid services: open maps, a built-in model and a built-in multilingual assistant." },
]

const PROCESS = [
  { icon: BarChart3, title: "Learn from history", desc: "Past incidents by zone, hour and type, with each zone's lighting, CCTV, crowding and police presence." },
  { icon: BrainCircuit, title: "Forecast each hour", desc: "An XGBoost model estimates how serious likely incidents are; history and the calendar estimate how many." },
  { icon: Route, title: "Plan patrols", desc: "The riskiest windows get patrols with stops on real incident clusters and a reason for each zone and officer count." },
  { icon: Shield, title: "Respond in the field", desc: "Officers follow the route, check in, file FIRs with photos, report crowds and raise SOS alerts." },
]

const TEAM = [
  { name: "Ashwin Deshmukh", role: "Lead Developer", desc: "Full-stack engineer working on AI for urban safety." },
  { name: "Priya Sharma", role: "ML Engineer", desc: "Predictive modelling and spatial-temporal crime analysis." },
  { name: "Rohit Patil", role: "Frontend Lead", desc: "Dashboards and real-time data views." },
  { name: "Meera Nair", role: "Data Analyst", desc: "Turns raw crime data into usable intelligence." },
]

function Block({ title, children, muted }: { title: string; children: React.ReactNode; muted?: boolean }) {
  return (
    <VStack as="section" gap={6} className={`px-4 py-14 sm:px-6 lg:px-8 ${muted ? "bg-surface" : ""}`}>
      <VStack gap={6} className="mx-auto w-full max-w-6xl">
        <Heading level={2}>{title}</Heading>
        {children}
      </VStack>
    </VStack>
  )
}

export default function AboutContent() {
  return (
    <VStack gap={0} className="min-h-dvh bg-body">
      <SiteHeader />
      <PageHero
        icon={Shield}
        eyebrow="About JanRakshAI"
        title="Public safety intelligence you can check"
        description="JanRakshAI helps police and city teams decide where to be and when, and shows the evidence for every recommendation."
      />

      <Block title="Our mission">
        <Grid columns={{ minWidth: 320, repeat: "fit" }} gap={8}>
          <VStack gap={3}>
            <Text type="large" color="secondary">
              Help law enforcement act before incidents happen, with recommendations they can understand and question.
            </Text>
            <Text type="body" color="secondary">
              Built for cities like Mumbai, the platform combines historical crime data, crowd patterns and the calendar to produce
              forecasts and plans for patrol officers, station heads and administrators.
            </Text>
          </VStack>
          <Grid columns={2} gap={4}>
            {FACTS.map((f) => (
              <Card key={f.label}>
                <VStack gap={1}>
                  <Heading level={2}>{f.num}</Heading>
                  <Text type="supporting">{f.label}</Text>
                </VStack>
              </Card>
            ))}
          </Grid>
        </Grid>
      </Block>

      <Block title="What we stand by" muted>
        <Grid columns={{ minWidth: 240, repeat: "fit" }} gap={4}>
          {VALUES.map((v) => (
            <Card key={v.title}>
              <VStack gap={2}>
                <Icon icon={v.icon} size="md" color="accent" />
                <Heading level={4}>{v.title}</Heading>
                <Text type="body" color="secondary">{v.desc}</Text>
              </VStack>
            </Card>
          ))}
        </Grid>
      </Block>

      <Block title="How it works">
        <Grid columns={{ minWidth: 240, repeat: "fit" }} gap={6}>
          {PROCESS.map((p, i) => (
            <VStack key={p.title} gap={2}>
              <HStack gap={2} vAlign="center">
                <Token label={String(i + 1)} size="sm" />
                <Icon icon={p.icon} size="sm" color="secondary" />
                <Heading level={4}>{p.title}</Heading>
              </HStack>
              <Text type="body" color="secondary">{p.desc}</Text>
            </VStack>
          ))}
        </Grid>
      </Block>

      <Block title="The team" muted>
        <Grid columns={{ minWidth: 220, repeat: "fit" }} gap={4}>
          {TEAM.map((m) => (
            <Card key={m.name}>
              <VStack gap={2}>
                <Avatar name={m.name} size="lg" />
                <Heading level={4}>{m.name}</Heading>
                <Text type="label" color="secondary">{m.role}</Text>
                <Text type="supporting">{m.desc}</Text>
              </VStack>
            </Card>
          ))}
        </Grid>
      </Block>

      <Block title="Bring it to your city">
        <HStack gap={3} wrap="wrap">
          <Button label="Request access" variant="primary" href="/request" />
          <Button label="Try the demo" variant="secondary" href="/login" />
        </HStack>
      </Block>

      <SiteFooter />
    </VStack>
  )
}
