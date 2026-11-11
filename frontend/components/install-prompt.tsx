"use client"

import React, { useEffect, useState } from "react"
import { usePathname } from "next/navigation"
import { Download, Share, SquarePlus, X, Zap, WifiOff, Smartphone } from "lucide-react"
import { Button } from "@/components/ui/button"
import { usePWAInstall } from "@/lib/use-pwa-install"
import { cn } from "@/lib/utils"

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
    <div
      role="dialog"
      aria-labelledby="install-title"
      className={cn(
        "fixed left-3 right-20 z-[990] animate-in fade-in slide-in-from-bottom-4 duration-300 sm:left-6 sm:right-auto sm:w-[380px]",
        abovePatrolNav ? "bottom-24 lg:bottom-6" : "bottom-4 sm:bottom-6",
      )}
    >
      <div className="relative overflow-hidden rounded-2xl border border-border bg-card p-4 text-card-foreground shadow-2xl">
        <div className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-orange-500/15 blur-2xl" />
        <button
          onClick={dismiss}
          className="absolute right-2 top-2 rounded-md p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground"
          aria-label="Not now"
        >
          <X className="h-4 w-4" />
        </button>
        <div className="flex items-start gap-3 pr-6">
          <img src="/icons/icon-192.png" alt="" className="h-12 w-12 shrink-0 rounded-xl shadow" />
          <div className="min-w-0">
            <p id="install-title" className="font-semibold">Install the JanRakshAI app</p>
            <p className="mt-0.5 text-xs text-muted-foreground">Quick access from your home screen, full-screen, like a native app.</p>
          </div>
        </div>

        <ul className="mt-3 grid grid-cols-3 gap-2 text-center text-[11px] text-muted-foreground">
          <li className="rounded-lg bg-muted/60 px-2 py-2"><Zap className="mx-auto mb-1 h-4 w-4 text-orange-500" />Opens instantly</li>
          <li className="rounded-lg bg-muted/60 px-2 py-2"><Smartphone className="mx-auto mb-1 h-4 w-4 text-primary" />Full screen</li>
          <li className="rounded-lg bg-muted/60 px-2 py-2"><WifiOff className="mx-auto mb-1 h-4 w-4 text-emerald-500" />Offline page</li>
        </ul>

        {canPrompt ? (
          <div className="mt-4 flex gap-2">
            <Button variant="outline" className="flex-1" onClick={dismiss}>Not now</Button>
            <Button className="flex-1 bg-orange-500 text-white hover:bg-orange-600" onClick={onInstall} disabled={busy}>
              <Download className="mr-2 h-4 w-4" /> Install
            </Button>
          </div>
        ) : (
          <div className="mt-4 space-y-2 rounded-lg border border-border bg-background/60 p-3 text-sm">
            <p className="flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary/15 text-xs font-bold text-primary">1</span>
              Tap <Share className="h-4 w-4 text-primary" aria-label="Share" /> <strong>Share</strong> in Safari
            </p>
            <p className="flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary/15 text-xs font-bold text-primary">2</span>
              Choose <SquarePlus className="h-4 w-4 text-primary" aria-hidden /> <strong>Add to Home Screen</strong>
            </p>
            <Button variant="outline" size="sm" className="mt-1 w-full" onClick={dismiss}>Got it</Button>
          </div>
        )}
      </div>
    </div>
  )
}
