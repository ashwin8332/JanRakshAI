"use client"

import { useCallback, useEffect, useState } from "react"

/**
 * PWA install support shared by the install popup and the landing page.
 *
 * Browsers fire `beforeinstallprompt` once, possibly before React mounts, so
 * the event is captured at module load and kept here. iPhone/iPad Safari has
 * no install API: there we show "Share > Add to Home Screen" instructions.
 */

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>
}

let deferred: BeforeInstallPromptEvent | null = null
let installedFlag = false
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((l) => l())

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault() // keep the browser mini-infobar from showing; we show our own prompt
    deferred = e as BeforeInstallPromptEvent
    notify()
  })
  window.addEventListener("appinstalled", () => {
    installedFlag = true
    deferred = null
    notify()
  })
}

function isStandalone() {
  if (typeof window === "undefined") return false
  return (
    installedFlag ||
    window.matchMedia?.("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

function isIOSSafari() {
  if (typeof navigator === "undefined") return false
  const ua = navigator.userAgent
  const iOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  const webkit = /WebKit/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua)
  return iOS && webkit
}

export function usePWAInstall() {
  const [, force] = useState(0)
  const [ios, setIOS] = useState(false)
  const [installed, setInstalled] = useState(false)

  useEffect(() => {
    const update = () => {
      setInstalled(isStandalone())
      force((n) => n + 1)
    }
    listeners.add(update)
    setIOS(isIOSSafari())
    update()
    return () => {
      listeners.delete(update)
    }
  }, [])

  const install = useCallback(async (): Promise<"accepted" | "dismissed" | "unavailable"> => {
    if (!deferred) return "unavailable"
    const event = deferred
    deferred = null // a prompt can only be used once
    await event.prompt()
    const { outcome } = await event.userChoice
    if (outcome === "accepted") installedFlag = true
    notify()
    return outcome
  }, [])

  return {
    /** Native install prompt available (Chrome, Edge, Samsung Internet, Android) */
    canPrompt: !!deferred && !installed,
    /** iPhone/iPad Safari: show manual instructions */
    showIOSInstructions: ios && !installed,
    installed,
    install,
  }
}
