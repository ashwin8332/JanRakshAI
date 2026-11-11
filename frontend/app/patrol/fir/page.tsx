"use client"

import React from "react"

import { useEffect, useRef, useState } from "react"
import { errorMessage, firsAPI } from "@/lib/api"
import { 
  FileText, 
  MapPin, 
  Camera, 
  Send,
  Save,
  Navigation,
  CheckCircle,
  ImagePlus,
  Loader2,
  X,
} from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

const crimeTypes = [
  "Theft",
  "Assault",
  "Robbery",
  "Vandalism",
  "Burglary",
  "Vehicle Theft",
  "Fraud",
  "Suspicious Activity",
  "Other"
]

interface FieldFIRForm {
  incidentType: string
  location: string
  date: string
  time: string
  description: string
  complainantName: string
  parties: string
}

const EMPTY_FORM: FieldFIRForm = {
  incidentType: "",
  location: "",
  date: "",
  time: "",
  description: "",
  complainantName: "",
  parties: "",
}

const DRAFT_KEY = "janrakshai.fieldFirDraft"
const MAX_PHOTOS = 3
const MAX_DATA_URL = 540_000 // backend limit is 550,000 characters per image

interface EvidencePhoto {
  name: string
  image: string
}

/** Downscale a photo to a JPEG data URL small enough to send with the FIR. */
async function compressPhoto(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error(`${file.name} is not an image.`)
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error(`Could not read ${file.name}. Try a JPEG or PNG photo.`))
      el.src = url
    })
    for (const [max, quality] of [[1280, 0.8], [1024, 0.72], [800, 0.65], [640, 0.6]] as const) {
      const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight))
      const canvas = document.createElement("canvas")
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale))
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale))
      const ctx = canvas.getContext("2d")
      if (!ctx) throw new Error("Image processing is not supported on this device.")
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
      const data = canvas.toDataURL("image/jpeg", quality)
      if (data.length <= MAX_DATA_URL) return data
    }
    throw new Error(`${file.name} is too large even after compression.`)
  } finally {
    URL.revokeObjectURL(url)
  }
}

function nowDateTime() {
  const now = new Date()
  const pad = (n: number) => String(n).padStart(2, "0")
  return {
    date: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`,
    time: `${pad(now.getHours())}:${pad(now.getMinutes())}`,
  }
}

export default function FieldFIR() {
  const [form, setForm] = useState<FieldFIRForm>(EMPTY_FORM)
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null)
  const [isGettingLocation, setIsGettingLocation] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submittedNumber, setSubmittedNumber] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [photos, setPhotos] = useState<EvidencePhoto[]>([])
  const [processing, setProcessing] = useState(false)
  const cameraInput = useRef<HTMLInputElement>(null)
  const galleryInput = useRef<HTMLInputElement>(null)
  const isSubmitted = submittedNumber !== null
  const location = form.location

  // Initialise date/time on the client (the page is statically prerendered)
  // and restore a saved draft if there is one.
  useEffect(() => {
    let draft: Partial<FieldFIRForm> = {}
    try {
      draft = JSON.parse(localStorage.getItem(DRAFT_KEY) || "{}")
    } catch {
      draft = {}
    }
    setForm({ ...EMPTY_FORM, ...nowDateTime(), ...draft })
  }, [])

  const update = (key: keyof FieldFIRForm) => (value: string) =>
    setForm(prev => ({ ...prev, [key]: value }))

  const setLocation = update("location")

  const handleGetLocation = () => {
    if (!("geolocation" in navigator)) {
      setError("GPS is not available on this device. Please enter the location manually.")
      return
    }
    setIsGettingLocation(true)
    setError(null)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords
        setCoords({ lat: latitude, lng: longitude })
        setForm(prev => ({
          ...prev,
          location: prev.location || `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`,
        }))
        setIsGettingLocation(false)
      },
      () => {
        setError("Could not get your location. Please allow location access or enter it manually.")
        setIsGettingLocation(false)
      },
      { enableHighAccuracy: true, timeout: 10000 },
    )
  }

  const addPhotos = async (list: FileList | null) => {
    if (!list?.length) return
    const room = MAX_PHOTOS - photos.length
    if (room <= 0) {
      setError(`You can attach up to ${MAX_PHOTOS} photos.`)
      return
    }
    const files = Array.from(list).slice(0, room)
    setProcessing(true)
    setError(null)
    const added: EvidencePhoto[] = []
    for (const file of files) {
      try {
        const image = await compressPhoto(file)
        const base = (file.name || "photo").replace(/\.[^.]+$/, "").slice(0, 80) || "photo"
        added.push({ name: `${base}.jpg`, image })
      } catch (err) {
        setError(errorMessage(err))
      }
    }
    setPhotos((p) => [...p, ...added].slice(0, MAX_PHOTOS))
    if (list.length > room) setNotice(`Only ${MAX_PHOTOS} photos can be attached; extra photos were skipped.`)
    setProcessing(false)
  }

  const handleSaveDraft = () => {
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(form))
      setNotice("Draft saved on this device.")
    } catch {
      setNotice("Could not save the draft on this device.")
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.incidentType) {
      setError("Please select an incident type.")
      return
    }
    setIsSubmitting(true)
    setError(null)
    setNotice(null)
    try {
      const fir = await firsAPI.create({
        incidentType: form.incidentType,
        incidentDate: form.date,
        incidentTime: form.time,
        location: form.location,
        latitude: coords?.lat,
        longitude: coords?.lng,
        description: form.description,
        complainantName: form.complainantName,
        accusedDescription: form.parties || undefined,
        evidence: photos.length ? photos : undefined,
      })
      try {
        localStorage.removeItem(DRAFT_KEY)
      } catch {
        // ignore storage errors
      }
      setSubmittedNumber(fir.firNumber)
    } catch (err) {
      setError(errorMessage(err, "Failed to submit the FIR. Please try again."))
    } finally {
      setIsSubmitting(false)
    }
  }

  const resetForm = () => {
    setForm({ ...EMPTY_FORM, ...nowDateTime() })
    setCoords(null)
    setPhotos([])
    setSubmittedNumber(null)
  }

  if (isSubmitted) {
    return (
      <div className="p-4 space-y-4">
        <Card className="border-success/50">
          <CardContent className="p-8 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-success/10 mb-4">
              <CheckCircle className="h-8 w-8 text-success" />
            </div>
            <h2 className="text-xl font-semibold text-foreground">FIR Submitted Successfully</h2>
            <p className="text-muted-foreground mt-2">Reference: {submittedNumber}</p>
            <p className="text-sm text-muted-foreground mt-1">
              The report has been sent to the Command Center
            </p>
            <Button onClick={resetForm} className="mt-6">
              File Another Report
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="p-4 space-y-4">
      {/* Header */}
      <Card>
        <CardContent className="p-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10">
              <FileText className="h-5 w-5 text-primary" />
            </div>
            <div>
              <h1 className="font-semibold text-foreground">Field FIR</h1>
              <p className="text-sm text-muted-foreground">On-ground incident reporting</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* FIR Form */}
      <Card>
        <CardHeader className="pb-4">
          <CardTitle className="text-lg">New Incident Report</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Crime Type */}
            <div className="space-y-2">
              <Label htmlFor="crimeType">Incident Type *</Label>
              <Select value={form.incidentType} onValueChange={update("incidentType")}>
                <SelectTrigger id="crimeType">
                  <SelectValue placeholder="Select incident type" />
                </SelectTrigger>
                <SelectContent>
                  {crimeTypes.map(type => (
                    <SelectItem key={type} value={type}>{type}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Location */}
            <div className="space-y-2">
              <Label htmlFor="location">Location *</Label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Input
                    id="location"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="Enter location or use GPS"
                    className="pr-10"
                    required
                  />
                  <MapPin className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                </div>
                <Button 
                  type="button" 
                  variant="outline" 
                  onClick={handleGetLocation}
                  disabled={isGettingLocation}
                  className="gap-2 bg-transparent"
                >
                  <Navigation className="h-4 w-4" />
                  {isGettingLocation ? "Getting..." : "GPS"}
                </Button>
              </div>
              {coords && (
                <p className="text-xs text-success flex items-center gap-1">
                  <CheckCircle className="h-3 w-3" />
                  GPS location captured
                </p>
              )}
            </div>

            {/* Date & Time */}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="date">Date *</Label>
                <Input 
                  id="date" 
                  type="date" 
                  value={form.date}
                  onChange={(e) => update("date")(e.target.value)}
                  required 
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="time">Time *</Label>
                <Input 
                  id="time" 
                  type="time" 
                  value={form.time}
                  onChange={(e) => update("time")(e.target.value)}
                  required 
                />
              </div>
            </div>

            {/* Description */}
            <div className="space-y-2">
              <Label htmlFor="description">Description *</Label>
              <textarea
                id="description"
                className="w-full min-h-[120px] rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                placeholder="Detailed description of the incident..."
                value={form.description}
                onChange={(e) => update("description")(e.target.value)}
                required
              />
            </div>

            {/* Complainant */}
            <div className="space-y-2">
              <Label htmlFor="complainant">Complainant Name *</Label>
              <Input
                id="complainant"
                placeholder="Person reporting the incident"
                value={form.complainantName}
                onChange={(e) => update("complainantName")(e.target.value)}
                required
              />
            </div>

            {/* Involved Parties */}
            <div className="space-y-2">
              <Label htmlFor="parties">Involved Parties (optional)</Label>
              <Input 
                id="parties" 
                placeholder="Names or descriptions of people involved"
                value={form.parties}
                onChange={(e) => update("parties")(e.target.value)}
              />
            </div>

            {/* Media Upload */}
            <div className="space-y-2">
              <Label>Attach Evidence (optional)</Label>
              <input ref={cameraInput} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1}
                aria-hidden="true" onChange={(e) => { addPhotos(e.target.files); e.target.value = "" }} />
              <input ref={galleryInput} type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" multiple className="sr-only" tabIndex={-1}
                aria-hidden="true" onChange={(e) => { addPhotos(e.target.files); e.target.value = "" }} />
              <div className="border-2 border-dashed border-border rounded-lg p-4 text-center">
                {photos.length > 0 ? (
                  <div className="mb-3 grid grid-cols-3 gap-2">
                    {photos.map((p, i) => (
                      <div key={i} className="relative overflow-hidden rounded-lg border border-border">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={p.image} alt={`Evidence photo ${i + 1}`} className="aspect-square w-full object-cover" />
                        <button type="button" aria-label={`Remove photo ${i + 1}`}
                          onClick={() => setPhotos((list) => list.filter((_, j) => j !== i))}
                          className="absolute right-1 top-1 flex h-7 w-7 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80">
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <>
                    <Camera className="h-8 w-8 text-muted-foreground mx-auto mb-2" />
                    <p className="text-sm text-muted-foreground mb-2">
                      Take a photo or choose from the gallery (up to {MAX_PHOTOS})
                    </p>
                  </>
                )}
                <div className="flex justify-center gap-2">
                  <Button type="button" variant="outline" size="sm" disabled={processing || photos.length >= MAX_PHOTOS}
                    onClick={() => cameraInput.current?.click()}>
                    <Camera className="h-4 w-4 mr-2" />
                    Camera
                  </Button>
                  <Button type="button" variant="outline" size="sm" disabled={processing || photos.length >= MAX_PHOTOS}
                    onClick={() => galleryInput.current?.click()}>
                    {processing ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <ImagePlus className="h-4 w-4 mr-2" />}
                    {processing ? "Processing..." : "Gallery"}
                  </Button>
                </div>
                {photos.length > 0 && (
                  <p className="mt-2 text-xs text-muted-foreground">{photos.length}/{MAX_PHOTOS} photos attached</p>
                )}
              </div>
            </div>

            {error && (
              <p role="alert" className="text-sm text-destructive">{error}</p>
            )}
            {notice && !error && (
              <p role="status" className="text-sm text-muted-foreground">{notice}</p>
            )}

            {/* Actions */}
            <div className="flex gap-3 pt-4">
              <Button type="button" variant="outline" className="flex-1 gap-2 bg-transparent" onClick={handleSaveDraft}>
                <Save className="h-4 w-4" />
                Save Draft
              </Button>
              <Button type="submit" className="flex-1 gap-2" disabled={isSubmitting || processing}>
                <Send className="h-4 w-4" />
                {isSubmitting ? "Submitting..." : "Submit FIR"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
