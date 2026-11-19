"use client"

import React from "react"
import { HStack, VStack } from "@astryxdesign/core/Stack"
import { Text } from "@astryxdesign/core/Text"

export interface TimelinePoint {
  hour: number
  value: number // 0..1 (risk) or 0..1.5 (crowd)
  level: string
}

const FILL: Record<string, string> = {
  critical: "fill-red-vivid",
  high: "fill-orange-vivid",
  medium: "fill-yellow-vivid",
  low: "fill-green-vivid",
}

/** 24 bars, one per hour, coloured by level; the current hour is outlined. */
export function RiskTimeline({
  points,
  currentHour,
  label,
  max = 1,
}: {
  points: TimelinePoint[]
  currentHour?: number
  label: string
  max?: number
}) {
  const H = 56
  const peak = points.reduce((a, b) => (b.value > a.value ? b : a), points[0])
  return (
    <VStack gap={1}>
      <svg
        viewBox={`0 0 240 ${H}`}
        preserveAspectRatio="none"
        role="img"
        aria-label={`${label}. Peak at ${String(peak?.hour ?? 0).padStart(2, "0")}:00.`}
        className="h-16 w-full"
      >
        {points.map((p) => {
          const h = Math.max(2, Math.min(1, p.value / max) * (H - 4))
          const isNow = p.hour === currentHour
          return (
            <rect
              key={p.hour}
              x={p.hour * 10 + 1}
              y={H - h}
              width={8}
              height={h}
              rx={1.5}
              className={`${FILL[(p.level || "").toLowerCase()] ?? "fill-gray-vivid"} ${isNow ? "stroke-primary" : ""}`}
              strokeWidth={isNow ? 1.5 : 0}
              opacity={currentHour === undefined || isNow ? 1 : 0.75}
            >
              <title>{`${String(p.hour).padStart(2, "0")}:00 · ${p.level} · ${Math.round(p.value * 100)}%`}</title>
            </rect>
          )
        })}
      </svg>
      <HStack hAlign="between">
        {["00:00", "06:00", "12:00", "18:00", "23:00"].map((t) => (
          <Text key={t} type="supporting" size="2xs" hasTabularNumbers>{t}</Text>
        ))}
      </HStack>
    </VStack>
  )
}
