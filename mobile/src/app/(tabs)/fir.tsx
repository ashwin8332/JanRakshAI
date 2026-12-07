import { useEffect, useState } from "react"
import { Image, Pressable, View } from "react-native"
import { Ionicons } from "@expo/vector-icons"
import * as ImagePicker from "expo-image-picker"
import { SaveFormat, manipulateAsync } from "expo-image-manipulator"
import { Banner, Body, Button, Card, Chip, EmptyState, Field, H2, Row, Screen } from "@/components/ui"
import { currentPatrol, errorMessage, firsAPI, patrolsAPI } from "@/lib/api"
import { nowDateTime } from "@/lib/format"
import { getCurrentCoords } from "@/lib/hooks"
import { storage } from "@/lib/storage"
import { useTheme } from "@/lib/theme"

const CRIME_TYPES = ["Theft", "Assault", "Robbery", "Vandalism", "Burglary", "Vehicle Theft", "Fraud", "Suspicious Activity", "Other"]
const DRAFT_KEY = "janrakshai.fieldFirDraft"
const MAX_PHOTOS = 3
const MAX_DATA_URL = 540_000 // backend accepts up to 550,000 characters per image

interface Form {
  incidentType: string
  location: string
  date: string
  time: string
  description: string
  complainantName: string
  parties: string
}

const EMPTY: Form = { incidentType: "", location: "", date: "", time: "", description: "", complainantName: "", parties: "" }

interface Photo {
  name: string
  image: string // data URL
}

/** Shrink a photo until it fits the backend's per-image limit, as a JPEG data URL. */
async function compress(uri: string, width?: number): Promise<string> {
  for (const [max, quality] of [[1280, 0.8], [1024, 0.72], [800, 0.65], [640, 0.6]] as const) {
    const actions = width && width > max ? [{ resize: { width: max } }] : width ? [] : [{ resize: { width: max } }]
    const out = await manipulateAsync(uri, actions, { compress: quality, format: SaveFormat.JPEG, base64: true })
    const data = `data:image/jpeg;base64,${out.base64}`
    if (out.base64 && data.length <= MAX_DATA_URL) return data
  }
  throw new Error("This photo is too large even after compression.")
}

export default function FieldFIR() {
  const t = useTheme()
  const [form, setForm] = useState<Form>(EMPTY)
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null)
  const [photos, setPhotos] = useState<Photo[]>([])
  const [busy, setBusy] = useState<"gps" | "photo" | "submit" | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [submitted, setSubmitted] = useState<string | null>(null)

  // Start with the current date and time, then restore a saved draft.
  useEffect(() => {
    ;(async () => {
      let draft: Partial<Form> = {}
      try {
        draft = JSON.parse((await storage.get(DRAFT_KEY)) || "{}")
      } catch {
        draft = {}
      }
      setForm({ ...EMPTY, ...nowDateTime(), ...draft })
    })()
  }, [])

  const set = (key: keyof Form) => (value: string) => setForm((f) => ({ ...f, [key]: value }))

  const useGps = async () => {
    setBusy("gps")
    setError(null)
    try {
      const c = await getCurrentCoords()
      setCoords(c)
      setForm((f) => ({ ...f, location: f.location || `${c.lat.toFixed(5)}, ${c.lng.toFixed(5)}` }))
    } catch (err) {
      setError(errorMessage(err, "Could not get your location. Enter it manually."))
    } finally {
      setBusy(null)
    }
  }

  const addPhotos = async (source: "camera" | "gallery") => {
    const room = MAX_PHOTOS - photos.length
    if (room <= 0) return setError(`You can attach up to ${MAX_PHOTOS} photos.`)
    setError(null)
    try {
      const perm = source === "camera" ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync()
      if (!perm.granted) {
        setError(source === "camera" ? "Camera permission was denied. Allow it in Settings to take evidence photos." : "Photo library permission was denied.")
        return
      }
      const result =
        source === "camera"
          ? await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 0.9 })
          : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsMultipleSelection: true, selectionLimit: room, quality: 0.9 })
      if (result.canceled) return
      setBusy("photo")
      const added: Photo[] = []
      for (const [i, asset] of result.assets.slice(0, room).entries()) {
        const image = await compress(asset.uri, asset.width)
        const base = (asset.fileName || `evidence-${Date.now()}-${i + 1}`).replace(/\.[^.]+$/, "").slice(0, 80)
        added.push({ name: `${base}.jpg`, image })
      }
      setPhotos((p) => [...p, ...added].slice(0, MAX_PHOTOS))
      if (result.assets.length > room) setNotice(`Only ${MAX_PHOTOS} photos can be attached; extra photos were skipped.`)
    } catch (err) {
      setError(errorMessage(err, "Could not add that photo."))
    } finally {
      setBusy(null)
    }
  }

  const saveDraft = async () => {
    await storage.set(DRAFT_KEY, JSON.stringify(form))
    setNotice("Draft saved on this device.")
  }

  const submit = async () => {
    if (!form.incidentType) return setError("Choose an incident type.")
    if (!form.location.trim()) return setError("Enter the location or tap Use GPS.")
    if (!form.description.trim()) return setError("Describe what happened.")
    if (!form.complainantName.trim()) return setError("Enter the complainant's name.")
    setBusy("submit")
    setError(null)
    setNotice(null)
    try {
      // Link the FIR to the officer's current patrol and zone, if any.
      const patrol = await patrolsAPI.getMine().then(currentPatrol).catch(() => null)
      const fir = await firsAPI.create({
        patrolId: patrol?.id,
        zoneId: patrol?.zoneId,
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
      await storage.remove(DRAFT_KEY)
      setSubmitted(fir.firNumber)
    } catch (err) {
      setError(errorMessage(err, "Failed to submit the FIR. Please try again."))
    } finally {
      setBusy(null)
    }
  }

  const reset = () => {
    setForm({ ...EMPTY, ...nowDateTime() })
    setCoords(null)
    setPhotos([])
    setSubmitted(null)
    setNotice(null)
  }

  if (submitted) {
    return (
      <Screen>
        <Card>
          <EmptyState
            icon="checkmark-circle-outline"
            title="FIR submitted"
            description={`Reference ${submitted}. The command center can see it now.`}
            action={<Button label="File another report" variant="primary" onPress={reset} />}
          />
        </Card>
      </Screen>
    )
  }

  return (
    <Screen>
      <Body subtle>Report an incident from the scene. Drafts are saved on this device.</Body>
      <Card>
        <H2>Incident type</H2>
        <Row gap={8} wrap>
          {CRIME_TYPES.map((c) => (
            <Chip key={c} label={c} selected={form.incidentType === c} onPress={() => set("incidentType")(c)} />
          ))}
        </Row>
      </Card>

      <Card>
        <Field label="Location" value={form.location} onChangeText={set("location")} placeholder="Street, landmark or address" />
        <Row wrap>
          <Button label="Use GPS" icon="navigate" loading={busy === "gps"} disabled={!!busy} onPress={useGps} />
          {coords ? (
            <Body subtle>
              GPS {coords.lat.toFixed(5)}, {coords.lng.toFixed(5)} attached
            </Body>
          ) : null}
        </Row>
        <Row gap={10}>
          <View style={{ flex: 1 }}>
            <Field label="Date" value={form.date} onChangeText={set("date")} placeholder="YYYY-MM-DD" />
          </View>
          <View style={{ flex: 1 }}>
            <Field label="Time" value={form.time} onChangeText={set("time")} placeholder="HH:MM" />
          </View>
        </Row>
        <Field label="What happened" value={form.description} onChangeText={set("description")} multiline placeholder="Describe the incident" />
        <Field label="Complainant name" value={form.complainantName} onChangeText={set("complainantName")} />
        <Field label="People involved" optional value={form.parties} onChangeText={set("parties")} placeholder="Names or descriptions" />
      </Card>

      <Card>
        <H2>Photo evidence</H2>
        <Body subtle>Optional, up to {MAX_PHOTOS} photos.</Body>
        {photos.length ? (
          <Row gap={10} wrap>
            {photos.map((p, i) => (
              <View key={i}>
                <Image source={{ uri: p.image }} style={{ width: 92, height: 92, borderRadius: 10, backgroundColor: t.muted }} accessibilityLabel={`Evidence photo ${i + 1}`} />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Remove evidence photo ${i + 1}`}
                  onPress={() => setPhotos((list) => list.filter((_, j) => j !== i))}
                  style={{ position: "absolute", top: -8, right: -8, backgroundColor: t.card, borderRadius: 12 }}
                  hitSlop={6}
                >
                  <Ionicons name="close-circle" size={24} color={t.danger} />
                </Pressable>
              </View>
            ))}
          </Row>
        ) : null}
        <Row gap={8}>
          <Button label="Camera" icon="camera" style={{ flex: 1 }} disabled={!!busy || photos.length >= MAX_PHOTOS} loading={busy === "photo"} onPress={() => addPhotos("camera")} />
          <Button label="Gallery" icon="images" style={{ flex: 1 }} disabled={!!busy || photos.length >= MAX_PHOTOS} onPress={() => addPhotos("gallery")} />
        </Row>
      </Card>

      {error ? <Banner tone="error" text={error} /> : null}
      {notice && !error ? <Banner text={notice} /> : null}

      <Row gap={8}>
        <Button label="Save draft" icon="save-outline" style={{ flex: 1 }} disabled={!!busy} onPress={saveDraft} />
        <Button label="Submit FIR" variant="primary" icon="send" style={{ flex: 1 }} loading={busy === "submit"} disabled={!!busy} onPress={submit} />
      </Row>
    </Screen>
  )
}
