"use client"

import React, { useState } from "react"
import { VStack, HStack } from "@astryxdesign/core/Stack"
import { Grid } from "@astryxdesign/core/Grid"
import { Card } from "@astryxdesign/core/Card"
import { Heading, Text } from "@astryxdesign/core/Text"
import { Slider } from "@astryxdesign/core/Slider"
import { Token } from "@astryxdesign/core/Token"
import { RiskTimeline } from "@/components/risk-timeline"
import { DriverList, LevelToken } from "@/components/page-states"
import { DEMO_DAY, EXPLORER_FORECAST as DEMO_FORECAST, EXPLORER_ZONE as DEMO_ZONE } from "@/lib/demo-forecast"

const PARTS = [
  { key: "history" as const, label: "Past incidents at this hour", cls: "bg-blue-vivid" },
  { key: "severity" as const, label: "How serious likely crimes are", cls: "bg-orange-vivid" },
  { key: "baseline" as const, label: "Zone's long-run risk", cls: "bg-purple-vivid" },
]

const hh = (h: number) => `${String(h).padStart(2, "0")}:00`

/** Drag through the day and watch the real forecast for one zone change, with its reasons. */
export function HourExplorer() {
  const [hour, setHour] = useState(18)
  const d = DEMO_FORECAST[hour]
  const total = d.parts.history + d.parts.severity + d.parts.baseline || 1

  return (
    <Card elevation="med" className="mx-auto w-full max-w-5xl">
      <VStack gap={6}>
        <HStack gap={3} hAlign="between" vAlign="center" wrap="wrap">
          <VStack gap={0.5}>
            <Heading level={3}>{DEMO_ZONE}, {DEMO_DAY}</Heading>
            <Text type="supporting">Real model output from the demo data. Drag to pick an hour.</Text>
          </VStack>
          <HStack gap={2} vAlign="center">
            <Text type="label" size="2xl" hasTabularNumbers>{hh(hour)}</Text>
            <LevelToken level={d.l} suffix={`${Math.round(d.r * 100)}%`} size="lg" />
          </HStack>
        </HStack>

        <VStack gap={2}>
          <RiskTimeline label={`Risk by hour in ${DEMO_ZONE}`} currentHour={hour} points={DEMO_FORECAST.map((x) => ({ hour: x.h, value: x.r, level: x.l }))} />
          <Slider label="Hour of the day" value={hour} onChange={(v: number) => setHour(v)} min={0} max={23} step={1} formatValue={hh} valueDisplay="none" />
        </VStack>

        <Grid columns={{ minWidth: 280, repeat: "fit" }} gap={6}>
          <VStack gap={3}>
            <Heading level={4}>Why {hh(hour)} looks like this</Heading>
            <DriverList
              dense
              drivers={d.why.map((w, i) => ({ key: String(i), label: i === 0 ? "Main reason" : "Also", detail: w, effect: "up" }))}
            />
            <HStack gap={2} wrap="wrap" vAlign="center">
              <Text type="supporting">Watch for</Text>
              {d.c && <Token label={d.c} size="sm" />}
              <Token label={`${d.n} past incidents at this hour`} size="sm" color="gray" />
            </HStack>
          </VStack>
          <VStack gap={3}>
            <Heading level={4}>How the score is built</Heading>
            <HStack gap={0} className="h-4 w-full overflow-hidden rounded-full bg-muted" aria-hidden="true">
              {PARTS.map((p) => (
                <VStack key={p.key} gap={0} className={`${p.cls} h-full transition-all duration-300`} style={{ width: `${(d.parts[p.key] / total) * 100}%` }} />
              ))}
            </HStack>
            <VStack gap={1.5}>
              {PARTS.map((p) => (
                <HStack key={p.key} gap={2} vAlign="center" hAlign="between">
                  <HStack gap={2} vAlign="center">
                    <VStack gap={0} className={`${p.cls} h-3 w-3 rounded-full`} aria-hidden="true" />
                    <Text type="body">{p.label}</Text>
                  </HStack>
                  <Text type="label" hasTabularNumbers>+{Math.round(d.parts[p.key] * 100)}</Text>
                </HStack>
              ))}
            </VStack>
            <Text type="supporting">Weights: past incidents 40%, severity 30%, zone baseline 30%. Lighting and CCTV gaps raise patrol priority.</Text>
          </VStack>
        </Grid>
      </VStack>
    </Card>
  )
}
