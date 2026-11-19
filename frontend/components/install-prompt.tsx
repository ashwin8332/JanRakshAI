"use client"

import { Download, Share, X } from "lucide-react"
import { Card } from "@astryxdesign/core/Card"
import { VStack, HStack } from "@astryxdesign/core/Stack"
import { Heading, Text } from "@astryxdesign/core/Text"
import { Button } from "@astryxdesign/core/Button"
import { IconButton } from "@astryxdesign/core/IconButton"
import { Icon } from "@astryxdesign/core/Icon"
import { BrandMark } from "@/components/brand"

import React, { useEffect, useState } from "react"
import { usePathname } from "next/navigation"
import { usePWAInstall } from "@/lib/use-pwa-install"

const DISMISS_KEY = "janrakshai.installDismissedAt"
const SNOOZE_DAYS = 14
const SHOW_AFTER_MS = 6000

function snoozed() {
  try {
    const at = Number(localStorage.getItem(DISMISS_KEY) || 0)
    return at > 0 && Date.now() - at < SNOOZE_DAYS * 86_400_000
  } catch {
    return false
  }
}

/** Friendly popup inviting visitors to install the app (once, then snoozed for 14 days). */
export default function InstallPrompt() {
  const pathname = usePathname()
  const { canPrompt, showIOSInstructions, installed, install } = usePWAInstall()
  const [visible, setVisible] = useState(false)
  const [busy, setBusy] = useState(false)

  const eligible = !installed && (canPrompt || showIOSInstructions)

  useEffect(() => {
    if (!eligible || snoozed()) return
    const t = setTimeout(() => setVisible(true), SHOW_AFTER_MS)
    return () => clearTimeout(t)
  }, [eligible])

  useEffect(() => {
    if (installed) setVisible(false)
  }, [installed])

  const dismiss = () => {
    setVisible(false)
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()))
    } catch {
      // ignore
    }
  }

  const onInstall = async () => {
    setBusy(true)
    const outcome = await install()
    setBusy(false)
    if (outcome !== "accepted") dismiss()
    else setVisible(false)
  }

  if (!visible || !eligible) return null
  const abovePatrolNav = pathname?.startsWith("/patrol")

  return (
    <Card
      elevation="high"
      role="dialog"
      aria-labelledby="install-title"
      className={`fixed left-3 right-20 z-[990] sm:left-6 sm:right-auto sm:w-[380px] ${abovePatrolNav ? "bottom-24 lg:bottom-6" : "bottom-4 sm:bottom-6"}`}
    >
      <VStack gap={3}>
        <HStack gap={3} vAlign="start">
          <BrandMark size={44} />
          <VStack gap={0.5} className="min-w-0 flex-1">
            <Heading level={4} id="install-title">Install the JanRakshAI app</Heading>
            <Text type="supporting">Opens from your home screen, full screen, with an offline page.</Text>
          </VStack>
          <IconButton label="Not now" variant="ghost" size="sm" icon={<Icon icon={X} size="sm" />} onClick={dismiss} />
        </HStack>
        {canPrompt ? (
          <HStack gap={2} hAlign="end">
            <Button label="Not now" variant="secondary" onClick={dismiss} />
            <Button label="Install" variant="primary" icon={<Icon icon={Download} size="sm" />} isLoading={busy} onClick={onInstall} />
          </HStack>
        ) : (
          <HStack gap={2} vAlign="center">
            <Icon icon={Share} size="sm" color="accent" />
            <Text type="body">Tap Share, then Add to Home Screen.</Text>
          </HStack>
        )}
      </VStack>
    </Card>
  )
}
