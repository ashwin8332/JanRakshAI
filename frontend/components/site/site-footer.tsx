"use client"

import React from "react"
import { Mail, MapPin, Phone, ShieldAlert } from "lucide-react"
import { VStack, HStack } from "@astryxdesign/core/Stack"
import { Grid } from "@astryxdesign/core/Grid"
import { Text } from "@astryxdesign/core/Text"
import { Icon } from "@astryxdesign/core/Icon"
import { Link } from "@astryxdesign/core/Link"
import { Divider } from "@astryxdesign/core/Divider"
import { Button } from "@astryxdesign/core/Button"
import { Brand } from "@/components/brand"

const COLUMNS = [
  { title: "Platform", links: [{ href: "/#features", label: "Features" }, { href: "/#how-it-works", label: "How it works" }, { href: "/login", label: "Sign in" }, { href: "/request", label: "Request access" }] },
  { title: "Organisation", links: [{ href: "/about", label: "About" }, { href: "/events", label: "Events" }, { href: "/contact", label: "Contact" }] },
]

export default function SiteFooter() {
  return (
    <VStack as="footer" gap={8} className="border-t border-border bg-surface px-4 py-12 sm:px-6 lg:px-8">
      <Grid columns={{ minWidth: 200, repeat: "fit" }} gap={8} className="mx-auto w-full max-w-7xl">
        <VStack gap={3}>
          <Brand />
          <Text type="supporting">Crime forecasting, patrol planning and crowd estimates for Indian cities, explained in plain language.</Text>
        </VStack>
        {COLUMNS.map((col) => (
          <VStack key={col.title} gap={2}>
            <Text type="label">{col.title}</Text>
            {col.links.map((l) => (
              <Link key={l.href} href={l.href} color="secondary">{l.label}</Link>
            ))}
          </VStack>
        ))}
        <VStack gap={2}>
          <Text type="label">Get in touch</Text>
          <HStack gap={2} vAlign="center"><Icon icon={Mail} size="xsm" color="secondary" /><Text type="supporting">contact@janrakshai.in</Text></HStack>
          <HStack gap={2} vAlign="center"><Icon icon={Phone} size="xsm" color="secondary" /><Text type="supporting">+91 22 2222 3333</Text></HStack>
          <HStack gap={2} vAlign="center"><Icon icon={MapPin} size="xsm" color="secondary" /><Text type="supporting">Mumbai, Maharashtra</Text></HStack>
          <HStack><Button label="Emergency? Call 112" variant="destructive" size="sm" href="tel:112" icon={<Icon icon={ShieldAlert} size="sm" />} /></HStack>
        </VStack>
      </Grid>
      <VStack gap={4} className="mx-auto w-full max-w-7xl">
        <Divider />
        <HStack hAlign="between" wrap="wrap" gap={2}>
          <Text type="supporting">&copy; {new Date().getFullYear()} JanRakshAI</Text>
          <Text type="supporting">Built for safer cities across India.</Text>
        </HStack>
      </VStack>
    </VStack>
  )
}
