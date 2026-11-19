"use client"

import React from "react"
import type { LucideIcon } from "lucide-react"
import { VStack } from "@astryxdesign/core/Stack"
import { Heading, Text } from "@astryxdesign/core/Text"
import { Token } from "@astryxdesign/core/Token"
import { Icon } from "@astryxdesign/core/Icon"

/** Plain, centred page heading for the public inner pages. */
export default function PageHero({
  icon,
  eyebrow,
  title,
  description,
  children,
}: {
  icon: LucideIcon
  eyebrow: string
  title: React.ReactNode
  description?: string
  children?: React.ReactNode
}) {
  return (
    <VStack as="section" gap={4} hAlign="center" className="border-b border-border bg-surface px-4 py-14 text-center sm:px-6 sm:py-20 lg:px-8">
      <Token label={eyebrow} icon={<Icon icon={icon} size="xsm" />} />
      <Heading level={1} type="display-2" justify="center" textWrap="balance">{title}</Heading>
      {description && <Text type="large" color="secondary" justify="center" textWrap="pretty" className="max-w-2xl">{description}</Text>}
      {children}
    </VStack>
  )
}

/** Kept for existing titles; now plain emphasis without gradients. */
export function Highlight({ children }: { children: React.ReactNode }) {
  return <>{children}</>
}
