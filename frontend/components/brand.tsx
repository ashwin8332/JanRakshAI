"use client"

import React from "react"
import { HStack, VStack } from "@astryxdesign/core/Stack"
import { Text } from "@astryxdesign/core/Text"

/** The JanRakshAI emblem (public/logo.svg). Decorative unless `label` is given. */
export function BrandMark({ size = 36, label }: { size?: number; label?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/logo.svg"
      alt={label ?? ""}
      aria-hidden={label ? undefined : true}
      width={size}
      height={size}
      className="shrink-0 rounded-full border border-border object-cover"
    />
  )
}

/** Emblem plus wordmark, used in the public header, footer and sign-in page. */
export function Brand({ size = 36, tagline = true }: { size?: number; tagline?: boolean }) {
  return (
    <HStack gap={2} vAlign="center">
      <BrandMark size={size} />
      <VStack gap={0}>
        <Text type="label" size="lg" weight="bold">JanRakshAI</Text>
        {tagline && <Text type="supporting" size="2xs">Smart safety intelligence</Text>}
      </VStack>
    </HStack>
  )
}
