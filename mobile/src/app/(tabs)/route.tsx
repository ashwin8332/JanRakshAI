import { useState } from "react"
import { Linking, Platform, Pressable, View } from "react-native"
import { Ionicons } from "@expo/vector-icons"
import { RouteMap, type MapStop } from "@/components/RouteMap"
import { Body, Button, Card, DriverList, EmptyState, ErrorState, H2, LevelBadge, Loading, Row, Screen } from "@/components/ui"
import { currentPatrol, errorMessage, patrolsAPI, predictionsAPI } from "@/lib/api"
import { percent } from "@/lib/format"
import { getCurrentCoords, useApi, useHour } from "@/lib/hooks"
import { notify } from "@/lib/notify"
import { useTheme } from "@/lib/theme"
import type { TimelineHour } from "@/lib/types"

async function loadRoute() {
  const patrol = currentPatrol(await patrolsAPI.getMine())
  let timeline: TimelineHour[] = []
  if (patrol?.zoneId) {
    try {
      timeline = (await predictionsAPI.getZoneTimeline(patrol.zoneId)).timeline
    } catch {
      timeline = []
    }
  }
  return { patrol, timeline }
}

/** Open turn-by-turn walking directions in the phone's maps app. */
function directionsTo(s: MapStop) {
  const label = encodeURIComponent(s.name ?? "Patrol stop")
  const url =
    Platform.OS === "ios"
      ? `http://maps.apple.com/?daddr=${s.lat},${s.lng}&dirflg=w&q=${label}`
      : Platform.OS === "android"
        ? `google.navigation:q=${s.lat},${s.lng}&mode=w`
        : `https://www.openstreetmap.org/directions?route=%3B${s.lat}%2C${s.lng}`
  Linking.openURL(url).catch(() => Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lng}&travelmode=walking`))
}

export default function RouteScreen() {
  const t = useTheme()
  const hour = useHour()
  const { data, error, loading, reload } = useApi(loadRoute)
  const [busy, setBusy] = useState<string | null>(null)

  const patrol = data?.patrol ?? null
  const stops = (patrol?.checkpoints ?? []).filter((s): s is MapStop => Number.isFinite(s.lat) && Number.isFinite(s.lng))
  const done = patrol?.completedCheckpoints ?? 0
  const reasons = patrol?.routeData?.reasons ?? []
  const nowRisk = data?.timeline.find((h) => h.hour === hour)

  const run = async (key: string, action: () => Promise<unknown>, success: string) => {
    setBusy(key)
    try {
      await action()
      notify(success)
      await reload()
    } catch (err) {
      notify("Could not complete that", errorMessage(err))
    } finally {
      setBusy(null)
    }
  }

  return (
    <Screen refreshing={loading && !!data} onRefresh={reload}>
      {error && !data ? (
        <ErrorState message={error} onRetry={reload} />
      ) : !data ? (
        <Loading />
      ) : !patrol ? (
        <Card>
          <EmptyState icon="navigate-outline" title="No active patrol" description="When the command center assigns you a patrol, its route and stops appear here." />
        </Card>
      ) : (
        <>
          <Body subtle>
            {patrol.patrolNumber} · {patrol.zone?.name ?? "No zone"} · {done} of {patrol.totalCheckpoints} stops visited
          </Body>
          <RouteMap patrol={patrol} stops={stops} done={done} />
          <View style={{ gap: 8 }}>
            {done < stops.length ? (
              <Button
                label="Check in at next stop"
                variant="primary"
                icon="flag"
                loading={busy === "checkin"}
                disabled={!!busy}
                onPress={() => run("checkin", () => patrolsAPI.completeCheckpoint(patrol.id), `Checked in at ${stops[done]?.name ?? "the stop"}`)}
              />
            ) : null}
            <Button
              label="Share my location"
              icon="locate"
              loading={busy === "loc"}
              disabled={!!busy}
              onPress={() =>
                run(
                  "loc",
                  async () => {
                    const { lat, lng } = await getCurrentCoords()
                    await patrolsAPI.updateLocation(patrol.id, lat, lng)
                  },
                  "Location shared with the command center",
                )
              }
            />
          </View>

          <Card>
            <H2>Stops</H2>
            {stops.length === 0 ? <Body subtle>This patrol has no mapped stops.</Body> : null}
            {stops.map((s, i) => {
              const state = i < done ? "done" : i === done ? "next" : "later"
              return (
                <Pressable
                  key={i}
                  accessibilityRole="button"
                  accessibilityLabel={`Directions to stop ${i + 1}, ${s.name ?? ""}`}
                  onPress={() => directionsTo(s)}
                  style={{ flexDirection: "row", gap: 10, alignItems: "flex-start", paddingVertical: 6 }}
                >
                  <Ionicons
                    name={state === "done" ? "checkmark-circle" : state === "next" ? "radio-button-on" : "ellipse-outline"}
                    size={22}
                    color={state === "done" ? t.success : state === "next" ? t.accent : t.subtle}
                  />
                  <View style={{ flex: 1 }}>
                    <Body bold>
                      {i + 1}. {s.name ?? `Stop ${i + 1}`}
                      {state === "next" ? " (next)" : ""}
                    </Body>
                    {s.detail ? <Body subtle>{s.detail}</Body> : null}
                  </View>
                  <Ionicons name="navigate-outline" size={18} color={t.subtle} />
                </Pressable>
              )
            })}
            {stops.length ? <Body subtle>Tap a stop for walking directions.</Body> : null}
          </Card>

          {reasons.length ? (
            <Card>
              <H2>Why this route</H2>
              {reasons.map((r, i) => (
                <Row key={i} style={{ alignItems: "flex-start" }}>
                  <Body subtle>•</Body>
                  <Body style={{ flex: 1 }}>{r}</Body>
                </Row>
              ))}
            </Card>
          ) : null}

          {nowRisk ? (
            <Card>
              <Row wrap>
                <H2>Risk now</H2>
                <LevelBadge level={nowRisk.risk_level} suffix={percent(nowRisk.combined_risk)} />
              </Row>
              <DriverList drivers={nowRisk.drivers} max={3} />
            </Card>
          ) : null}
        </>
      )}
    </Screen>
  )
}
