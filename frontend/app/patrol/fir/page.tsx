"use client"

import React from "react"

import { useEffect, useRef, useState } from "react"
import { errorMessage, firsAPI } from "@/lib/api"
import { Camera, CheckCircle, ImagePlus, Navigation, Save, Send } from "lucide-react"
import { VStack, HStack } from "@astryxdesign/core/Stack"
import { Card } from "@astryxdesign/core/Card"
import { Heading, Text } from "@astryxdesign/core/Text"
import { Button } from "@astryxdesign/core/Button"
import { Icon } from "@astryxdesign/core/Icon"
import { TextInput } from "@astryxdesign/core/TextInput"
import { TextArea } from "@astryxdesign/core/TextArea"
import { Selector } from "@astryxdesign/core/Selector"
import { Banner } from "@astryxdesign/core/Banner"
import { Thumbnail } from "@astryxdesign/core/Thumbnail"
import { EmptyState } from "@/components/page-states"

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

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault()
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
      <VStack gap={4} className="mx-auto w-full max-w-2xl p-4 lg:p-6">
        <Card>
          <EmptyState
            icon={CheckCircle}
            title="FIR submitted"
            description={`Reference ${submittedNumber}. The command center can see it now.`}
            action={<Button label="File another report" variant="primary" onClick={resetForm} />}
          />
        </Card>
      </VStack>
    )
  }

  return (
    <VStack gap={5} className="mx-auto w-full max-w-2xl p-4 lg:p-6">
      <VStack gap={1}>
        <Heading level={1}>Field FIR</Heading>
        <Text type="supporting">Report an incident from the scene. Drafts are saved on this device.</Text>
      </VStack>
      <Card>
        <form onSubmit={handleSubmit} noValidate>
        <VStack gap={4}>
          <Selector label="Incident type" value={form.incidentType} onChange={update("incidentType")} placeholder="Choose a type" options={crimeTypes} />
          <VStack gap={2}>
            <TextInput label="Location" value={location} onChange={setLocation} placeholder="Street, landmark or address" />
            <HStack gap={2} vAlign="center" wrap="wrap">
              <Button label={isGettingLocation ? "Getting location" : "Use GPS"} variant="secondary" size="sm" icon={<Icon icon={Navigation} size="sm" />} isLoading={isGettingLocation} onClick={handleGetLocation} />
              {coords && <Text type="supporting">GPS {coords.lat.toFixed(5)}, {coords.lng.toFixed(5)} attached</Text>}
            </HStack>
          </VStack>
          <HStack gap={3} wrap="wrap">
            <TextInput label="Date" value={form.date} onChange={update("date")} placeholder="YYYY-MM-DD" width={180} />
            <TextInput label="Time" value={form.time} onChange={update("time")} placeholder="HH:MM" width={140} />
          </HStack>
          <TextArea label="What happened" value={form.description} onChange={update("description")} rows={4} placeholder="Describe the incident" />
          <TextInput label="Complainant name" value={form.complainantName} onChange={update("complainantName")} />
          <TextInput label="People involved" value={form.parties} onChange={update("parties")} isOptional placeholder="Names or descriptions" />

          <VStack gap={2}>
            <Text type="label">Photo evidence (optional, up to {MAX_PHOTOS})</Text>
            <input ref={cameraInput} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => { addPhotos(e.target.files); e.target.value = "" }} />
            <input ref={galleryInput} type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" multiple className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => { addPhotos(e.target.files); e.target.value = "" }} />
            {photos.length > 0 && (
              <HStack gap={2} wrap="wrap">
                {photos.map((p, i) => (
                  <Thumbnail key={i} src={p.image} alt={`Evidence photo ${i + 1}`} label={`Evidence photo ${i + 1}`} onRemove={() => setPhotos((list) => list.filter((_, j) => j !== i))} showRemoveOn="always" />
                ))}
              </HStack>
            )}
            <HStack gap={2} wrap="wrap">
              <Button label="Camera" variant="secondary" size="sm" icon={<Icon icon={Camera} size="sm" />} isDisabled={processing || photos.length >= MAX_PHOTOS} onClick={() => cameraInput.current?.click()} />
              <Button label={processing ? "Processing" : "Gallery"} variant="secondary" size="sm" icon={<Icon icon={ImagePlus} size="sm" />} isLoading={processing} isDisabled={photos.length >= MAX_PHOTOS} onClick={() => galleryInput.current?.click()} />
              {photos.length > 0 && <Text type="supporting">{photos.length} of {MAX_PHOTOS} attached</Text>}
            </HStack>
          </VStack>

          {error && <Banner status="error" title={error} collapsible={false} />}
          {notice && !error && <Banner status="info" title={notice} collapsible={false} />}

          <HStack gap={2} wrap="wrap">
            <Button label="Save draft" variant="secondary" icon={<Icon icon={Save} size="sm" />} onClick={handleSaveDraft} />
            <Button label={isSubmitting ? "Submitting" : "Submit FIR"} type="submit" variant="primary" icon={<Icon icon={Send} size="sm" />} isLoading={isSubmitting} isDisabled={processing} />
          </HStack>
        </VStack>
        </form>
      </Card>
    </VStack>
  )
}
