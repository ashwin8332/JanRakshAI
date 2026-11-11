"use client"

/**
 * Body-cam
 * --------
 * Real camera capture in the browser:
 *  - live preview (rear camera by default) with front/back switching
 *  - recording via MediaRecorder; clips are saved on this device (download)
 *  - snapshots
 *  - clear guidance for every camera error (permission, missing device,
 *    camera busy, insecure connection)
 *  - reports RECORDING / OFFLINE to the officer's active patrol so the
 *    command centre's monitoring screen reflects it
 */

import React, { useCallback, useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import {
  AlertTriangle, Battery, BatteryCharging, Camera, CameraOff, Circle, Download, HardDrive, Loader2, Mic, MicOff,
  RefreshCw, Square, SwitchCamera, Trash2, Video, Wifi, WifiOff,
} from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { patrolsAPI } from "@/lib/api"
import type { Patrol } from "@/app/api/index"

type CamState = "idle" | "starting" | "live" | "error"
type Facing = "environment" | "user"

interface Clip {
  id: number
  url: string
  name: string
  size: number
  seconds: number
}

interface DeviceInfo {
  battery: { level: number; charging: boolean } | null
  online: boolean
  network: string | null
  storageFree: number | null
}

function cameraErrorMessage(err: unknown): string {
  const name = (err as { name?: string })?.name
  switch (name) {
    case "NotAllowedError":
    case "PermissionDeniedError":
      return "Camera permission was denied. Allow camera access in your browser's site settings (the lock icon next to the address), then tap Try again."
    case "NotFoundError":
    case "DevicesNotFoundError":
      return "No camera was found on this device."
    case "NotReadableError":
    case "TrackStartError":
      return "The camera is being used by another app. Close other camera apps or browser tabs, then tap Try again."
    case "OverconstrainedError":
      return "This camera does not support the requested settings."
    case "SecurityError":
      return "Camera access is blocked on this connection. Open the app over HTTPS."
    case "AbortError":
      return "The camera could not be started. Please try again."
    default:
      return "The camera could not be started. Please try again."
  }
}

function pickMimeType(): string | undefined {
  if (typeof MediaRecorder === "undefined") return undefined
  const candidates = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm", "video/mp4;codecs=avc1,mp4a", "video/mp4"]
  return candidates.find((t) => MediaRecorder.isTypeSupported?.(t))
}

const fmtTime = (s: number) =>
  [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map((n) => String(n).padStart(2, "0")).join(":")
const fmtBytes = (b: number) => (b > 1e9 ? `${(b / 1e9).toFixed(1)} GB` : b > 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1e3))} KB`)

export default function BodycamControl() {
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const recorderRef = useRef<MediaRecorder | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const clipsRef = useRef<Clip[]>([])
  const clipId = useRef(0)

  const [state, setState] = useState<CamState>("idle")
  const [error, setError] = useState<string | null>(null)
  const [facing, setFacing] = useState<Facing>("environment")
  const [hasMultipleCameras, setHasMultipleCameras] = useState(false)
  const [withAudio, setWithAudio] = useState(true)
  const [audioActive, setAudioActive] = useState(false)
  const [recording, setRecording] = useState(false)
  const [seconds, setSeconds] = useState(0)
  const [clips, setClips] = useState<Clip[]>([])
  const [clock, setClock] = useState("")
  const [patrol, setPatrol] = useState<Patrol | null>(null)
  const [device, setDevice] = useState<DeviceInfo>({ battery: null, online: true, network: null, storageFree: null })
  const [supported, setSupported] = useState(true)

  clipsRef.current = clips

  // Clock overlay (client only, avoids hydration mismatch)
  useEffect(() => {
    const tick = () => setClock(new Date().toLocaleString(undefined, { dateStyle: "short", timeStyle: "medium" }))
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [])

  // Feature support + the officer's active patrol
  useEffect(() => {
    setSupported(!!navigator.mediaDevices?.getUserMedia && window.isSecureContext)
    patrolsAPI
      .getMine()
      .then((list: Patrol[]) => setPatrol(list.find((p) => p.status === "ACTIVE" || p.status === "PAUSED") ?? null))
      .catch(() => setPatrol(null))
  }, [])

  // Real device status (only what the browser exposes)
  useEffect(() => {
    let battery: { level: number; charging: boolean; addEventListener: (e: string, f: () => void) => void } | null = null
    const nav = navigator as Navigator & {
      getBattery?: () => Promise<typeof battery>
      connection?: { effectiveType?: string; addEventListener?: (e: string, f: () => void) => void }
    }
    const update = async () => {
      let storageFree: number | null = null
      try {
        const est = await navigator.storage?.estimate?.()
        if (est?.quota != null && est.usage != null) storageFree = est.quota - est.usage
      } catch {
        storageFree = null
      }
      setDevice({
        battery: battery ? { level: battery.level, charging: battery.charging } : null,
        online: navigator.onLine,
        network: nav.connection?.effectiveType ?? null,
        storageFree,
      })
    }
    nav.getBattery?.().then((b) => {
      battery = b
      b?.addEventListener("levelchange", update)
      b?.addEventListener("chargingchange", update)
      update()
    }).catch(() => undefined)
    window.addEventListener("online", update)
    window.addEventListener("offline", update)
    nav.connection?.addEventListener?.("change", update)
    update()
    const id = setInterval(update, 30_000)
    return () => {
      clearInterval(id)
      window.removeEventListener("online", update)
      window.removeEventListener("offline", update)
    }
  }, [])

  const reportStatus = useCallback(
    (status: "RECORDING" | "OFFLINE" | "PAUSED") => {
      if (!patrol) return
      patrolsAPI.update(patrol.id, { bodycamStatus: status }).catch(() => undefined)
    },
    [patrol],
  )

  const stopStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
    if (videoRef.current) videoRef.current.srcObject = null
  }, [])

  const startCamera = useCallback(
    async (wantFacing: Facing = facing, wantAudio: boolean = withAudio) => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setError(window.isSecureContext
          ? "This browser does not support camera access. Try the latest Chrome, Edge, Firefox or Safari."
          : "Camera access needs a secure (HTTPS) connection.")
        setState("error")
        return
      }
      setState("starting")
      setError(null)
      stopStream()
      const video: MediaTrackConstraints = { facingMode: { ideal: wantFacing }, width: { ideal: 1280 }, height: { ideal: 720 } }
      let stream: MediaStream | null = null
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video, audio: wantAudio })
      } catch (err) {
        const name = (err as { name?: string })?.name
        try {
          if (wantAudio && (name === "NotAllowedError" || name === "NotFoundError" || name === "NotReadableError")) {
            // Microphone refused or missing: carry on with video only
            stream = await navigator.mediaDevices.getUserMedia({ video, audio: false })
            toast.message("Recording without sound", { description: "Microphone access was not available." })
          } else if (name === "OverconstrainedError") {
            stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: wantAudio })
          } else {
            throw err
          }
        } catch (err2) {
          setError(cameraErrorMessage(err2))
          setState("error")
          return
        }
      }
      streamRef.current = stream
      setAudioActive(stream.getAudioTracks().length > 0)
      const v = videoRef.current
      if (v) {
        v.srcObject = stream
        v.muted = true
        await v.play().catch(() => undefined)
      }
      // Camera stopped by the OS / unplugged
      stream.getVideoTracks()[0]?.addEventListener("ended", () => {
        setState("error")
        setError("The camera was disconnected or stopped by the system. Tap Try again.")
      })
      try {
        const devices = await navigator.mediaDevices.enumerateDevices()
        setHasMultipleCameras(devices.filter((d) => d.kind === "videoinput").length > 1)
      } catch {
        setHasMultipleCameras(false)
      }
      setState("live")
    },
    [facing, withAudio, stopStream],
  )

  const finishRecording = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current)
    timerRef.current = null
    setRecording(false)
  }, [])

  const startRecording = () => {
    const stream = streamRef.current
    if (!stream) return
    if (typeof MediaRecorder === "undefined") {
      toast.error("Recording is not supported in this browser.")
      return
    }
    const mimeType = pickMimeType()
    let recorder: MediaRecorder
    try {
      recorder = new MediaRecorder(stream, mimeType ? { mimeType, videoBitsPerSecond: 2_500_000 } : undefined)
    } catch {
      toast.error("Recording could not start on this device.")
      return
    }
    chunksRef.current = []
    const startedAt = Date.now()
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunksRef.current.push(e.data)
    }
    recorder.onstop = () => {
      const type = recorder.mimeType || mimeType || "video/webm"
      const blob = new Blob(chunksRef.current, { type })
      chunksRef.current = []
      if (blob.size > 0) {
        const ext = type.includes("mp4") ? "mp4" : "webm"
        const stamp = new Date(startedAt).toISOString().slice(0, 19).replace(/[:T]/g, "-")
        const clip: Clip = {
          id: ++clipId.current,
          url: URL.createObjectURL(blob),
          name: `bodycam-${patrol?.patrolNumber ?? "unit"}-${stamp}.${ext}`,
          size: blob.size,
          seconds: Math.max(1, Math.round((Date.now() - startedAt) / 1000)),
        }
        setClips((c) => [clip, ...c])
        toast.success("Recording saved", { description: "Download it below to keep a copy on this device." })
      }
      finishRecording()
      reportStatus("OFFLINE")
    }
    recorder.onerror = () => {
      toast.error("Recording stopped because of an error.")
      finishRecording()
    }
    recorder.start(1000) // gather data every second so long recordings are not lost
    recorderRef.current = recorder
    setSeconds(0)
    setRecording(true)
    timerRef.current = setInterval(() => setSeconds((s) => s + 1), 1000)
    reportStatus("RECORDING")
  }

  const stopRecording = () => {
    const r = recorderRef.current
    if (r && r.state !== "inactive") r.stop()
    recorderRef.current = null
  }

  const switchCamera = async () => {
    if (recording) {
      toast.message("Stop recording before switching cameras.")
      return
    }
    const next: Facing = facing === "environment" ? "user" : "environment"
    setFacing(next)
    await startCamera(next)
  }

  const toggleAudio = async () => {
    if (recording) {
      toast.message("Stop recording before changing the microphone setting.")
      return
    }
    const next = !withAudio
    setWithAudio(next)
    if (state === "live") await startCamera(facing, next)
  }

  const takeSnapshot = () => {
    const v = videoRef.current
    if (!v || !v.videoWidth) return
    const canvas = document.createElement("canvas")
    canvas.width = v.videoWidth
    canvas.height = v.videoHeight
    const ctx = canvas.getContext("2d")
    if (!ctx) return
    ctx.drawImage(v, 0, 0)
    ctx.fillStyle = "rgba(0,0,0,0.55)"
    ctx.fillRect(0, canvas.height - 36, canvas.width, 36)
    ctx.fillStyle = "#fff"
    ctx.font = "16px sans-serif"
    ctx.fillText(`${patrol?.patrolNumber ?? "JanRakshAI"}  ${new Date().toLocaleString()}`, 12, canvas.height - 12)
    canvas.toBlob((blob) => {
      if (!blob) return
      const a = document.createElement("a")
      a.href = URL.createObjectURL(blob)
      a.download = `snapshot-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.jpg`
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 5000)
      toast.success("Snapshot saved")
    }, "image/jpeg", 0.9)
  }

  const deleteClip = (id: number) => {
    setClips((list) => {
      const clip = list.find((c) => c.id === id)
      if (clip) URL.revokeObjectURL(clip.url)
      return list.filter((c) => c.id !== id)
    })
  }

  // Warn before leaving mid-recording; always release the camera on exit
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (recorderRef.current) e.preventDefault()
    }
    window.addEventListener("beforeunload", onBeforeUnload)
    return () => window.removeEventListener("beforeunload", onBeforeUnload)
  }, [])

  useEffect(() => {
    return () => {
      if (recorderRef.current && recorderRef.current.state !== "inactive") recorderRef.current.stop()
      if (timerRef.current) clearInterval(timerRef.current)
      streamRef.current?.getTracks().forEach((t) => t.stop())
      clipsRef.current.forEach((c) => URL.revokeObjectURL(c.url))
    }
  }, [])

  const BatteryIcon = device.battery?.charging ? BatteryCharging : Battery

  return (
    <div className="mx-auto max-w-3xl space-y-4 p-4 lg:p-6">
      <Card className="overflow-hidden">
        <CardContent className="p-0">
          <div className="relative aspect-video w-full bg-black">
            <video
              ref={videoRef}
              className={`h-full w-full object-cover ${facing === "user" ? "-scale-x-100" : ""} ${state === "live" ? "" : "invisible"}`}
              playsInline
              muted
              autoPlay
              aria-label="Body camera preview"
            />

            {state !== "live" && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center text-white">
                {state === "starting" ? (
                  <>
                    <Loader2 className="h-10 w-10 animate-spin text-white/70" />
                    <p className="text-sm text-white/80">Starting camera… allow access if your browser asks.</p>
                  </>
                ) : state === "error" ? (
                  <>
                    <AlertTriangle className="h-10 w-10 text-amber-400" />
                    <p role="alert" className="max-w-md text-sm text-white/90">{error}</p>
                    <Button variant="secondary" onClick={() => startCamera()}>
                      <RefreshCw className="mr-2 h-4 w-4" /> Try again
                    </Button>
                  </>
                ) : !supported ? (
                  <>
                    <CameraOff className="h-10 w-10 text-white/60" />
                    <p className="max-w-md text-sm text-white/80">
                      Camera access needs a secure (HTTPS) connection and a modern browser.
                    </p>
                  </>
                ) : (
                  <>
                    <Camera className="h-12 w-12 text-white/60" />
                    <p className="font-medium">Camera is off</p>
                    <p className="text-sm text-white/60">Your browser will ask for permission the first time.</p>
                    <Button onClick={() => startCamera()} className="mt-1 bg-orange-500 text-white hover:bg-orange-600">
                      <Video className="mr-2 h-4 w-4" /> Start camera
                    </Button>
                  </>
                )}
              </div>
            )}

            {recording && (
              <div className="absolute left-3 top-3 flex items-center gap-2 rounded-full bg-red-600 px-3 py-1 text-sm font-semibold text-white shadow">
                <span className="h-2 w-2 animate-pulse rounded-full bg-white" /> REC {fmtTime(seconds)}
              </div>
            )}
            {state === "live" && (
              <div className="absolute bottom-3 left-3 rounded bg-black/60 px-2 py-1 font-mono text-xs text-white">
                {patrol?.patrolNumber ? `${patrol.patrolNumber} · ` : ""}{clock}
              </div>
            )}
            {state === "live" && !audioActive && (
              <div className="absolute right-3 top-3 flex items-center gap-1 rounded-full bg-black/60 px-2 py-1 text-xs text-white">
                <MicOff className="h-3.5 w-3.5" /> No sound
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2 p-4">
            {state === "live" ? (
              <>
                {recording ? (
                  <Button size="lg" variant="destructive" onClick={stopRecording} className="min-w-44">
                    <Square className="mr-2 h-4 w-4 fill-current" /> Stop recording
                  </Button>
                ) : (
                  <Button size="lg" onClick={startRecording} className="min-w-44 bg-red-600 text-white hover:bg-red-700">
                    <Circle className="mr-2 h-4 w-4 fill-current" /> Start recording
                  </Button>
                )}
                <Button size="lg" variant="outline" onClick={takeSnapshot} aria-label="Take snapshot">
                  <Camera className="h-5 w-5" />
                </Button>
                {hasMultipleCameras && (
                  <Button size="lg" variant="outline" onClick={switchCamera} aria-label="Switch camera" disabled={recording}>
                    <SwitchCamera className="h-5 w-5" />
                  </Button>
                )}
                <Button size="lg" variant="outline" onClick={toggleAudio} aria-label={withAudio ? "Turn microphone off" : "Turn microphone on"} disabled={recording}>
                  {withAudio ? <Mic className="h-5 w-5" /> : <MicOff className="h-5 w-5" />}
                </Button>
                {!recording && (
                  <Button size="lg" variant="ghost" onClick={() => { stopStream(); setState("idle") }}>
                    Turn off
                  </Button>
                )}
              </>
            ) : (
              <p className="text-center text-sm text-muted-foreground">
                {patrol ? `Linked to patrol ${patrol.patrolNumber}. ` : ""}Recordings stay on this device until you download them.
              </p>
            )}
          </div>
        </CardContent>
      </Card>

      {clips.length > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Recordings on this device</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {clips.map((c) => (
              <div key={c.id} className="flex items-center gap-3 rounded-lg border border-border p-3">
                <Video className="h-5 w-5 shrink-0 text-primary" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{c.name}</p>
                  <p className="text-xs text-muted-foreground">{fmtTime(c.seconds)} · {fmtBytes(c.size)}</p>
                </div>
                <Button size="sm" asChild>
                  <a href={c.url} download={c.name}><Download className="mr-1 h-4 w-4" /> Save</a>
                </Button>
                <Button size="icon" variant="ghost" onClick={() => deleteClip(c.id)} aria-label="Delete recording">
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))}
            <p className="pt-1 text-xs text-muted-foreground">Recordings are removed when you leave this page. Save the ones you need.</p>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Device status</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-lg border border-border p-3">
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><Camera className="h-3.5 w-3.5" /> Camera</p>
            <Badge variant="outline" className={`mt-1.5 ${recording ? "border-red-500/50 text-red-600 dark:text-red-400" : state === "live" ? "border-emerald-500/50 text-emerald-600 dark:text-emerald-400" : ""}`}>
              {recording ? "Recording" : state === "live" ? "Live" : state === "error" ? "Error" : "Off"}
            </Badge>
          </div>
          <div className="rounded-lg border border-border p-3">
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              {device.online ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />} Network
            </p>
            <p className="mt-1.5 text-sm font-medium">{device.online ? (device.network ? device.network.toUpperCase() : "Online") : "Offline"}</p>
          </div>
          <div className="rounded-lg border border-border p-3">
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><BatteryIcon className="h-3.5 w-3.5" /> Battery</p>
            <p className="mt-1.5 text-sm font-medium">
              {device.battery ? `${Math.round(device.battery.level * 100)}%${device.battery.charging ? " · charging" : ""}` : "Not available"}
            </p>
          </div>
          <div className="rounded-lg border border-border p-3">
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><HardDrive className="h-3.5 w-3.5" /> Free space</p>
            <p className="mt-1.5 text-sm font-medium">{device.storageFree != null ? fmtBytes(device.storageFree) : "Not available"}</p>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
