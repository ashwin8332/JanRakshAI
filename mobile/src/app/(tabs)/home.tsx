import { useMemo, useState } from "react"
import { View } from "react-native"
import { router } from "expo-router"
import { Ionicons } from "@expo/vector-icons"
import {
  Badge,
  Body,
  Button,
  Card,
  DriverList,
  EmptyState,
  ErrorState,
  H1,
  H2,
  LevelBadge,
  Loading,
  Progress,
  RiskBars,
  Row,
  Screen,
} from "@/components/ui"
import { alertsAPI, currentPatrol, errorMessage, patrolsAPI, predictionsAPI } from "@/lib/api"
import { percent, timeAgo, titleCase } from "@/lib/format"
import { getCurrentCoords, useApi, useHour } from "@/lib/hooks"
import { confirm, notify } from "@/lib/notify"
import { useSession } from "@/lib/session"
import { levelColor, useTheme } from "@/lib/theme"
import type { Alert, TimelineHour } from "@/lib/types"

async function loadHome() {
  const [mine, alerts] = await Promise.all([patrolsAPI.getMine(), alertsAPI.getUnacknowledged()])
  const current = currentPatrol(mine)
  let timeline: TimelineHour[] = []
  if (current?.zoneId) {
    try {
      timeline = (await predictionsAPI.getZoneTimeline(current.zoneId)).timeline
    } catch {
      timeline = []
    }
  }
  return { current, completed: mine.filter((p) => p.status === "COMPLETED").length, alerts, timeline }
}

export default function Home() {
  const t = useTheme()
  const { user, signOut } = useSession()
  const hour = useHour()
  const { data, error, loading, reload, setData } = useApi(loadHome, { pollMs: 60_000 })
  const [busy, setBusy] = useState<string | null>(null)

  const patrol = data?.current ?? null
  const done = patrol?.completedCheckpoints ?? 0
  const total = patrol?.totalCheckpoints ?? 0
  const stops = patrol?.checkpoints ?? []
  const next = done < stops.length ? stops[done] : null
  const nowRisk = data?.timeline.find((h) => h.hour === hour)
  const peakAhead = useMemo(() => {
    const tl = data?.timeline ?? []
    const window = Array.from({ length: 6 }, (_, i) => tl.find((h) => h.hour === (hour + i) % 24)).filter(Boolean) as TimelineHour[]
    return window.reduce<TimelineHour | null>((a, b) => (!a || b.combined_risk > a.combined_risk ? b : a), null)
  }, [data?.timeline, hour])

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

  const sendSOS = async () => {
    const ok = await confirm({
      title: "Send an emergency alert?",
      message: "The command center is alerted immediately with your patrol and zone.",
      action: "Send SOS",
      destructive: true,
    })
    if (!ok) return
    const who = user?.name || user?.email || "patrol unit"
    run("sos", () => alertsAPI.createEmergency(`SOS from ${who}${patrol ? ` (${patrol.patrolNumber})` : ""}`, patrol?.id, patrol?.zoneId), "Emergency alert sent to the command center")
  }

  const shareLocation = () =>
    patrol &&
    run(
      "location",
      async () => {
        const { lat, lng } = await getCurrentCoords()
        await patrolsAPI.updateLocation(patrol.id, lat, lng)
      },
      "Location shared with the command center",
    )

  const endPatrol = async () => {
    if (!patrol) return
    const ok = await confirm({ title: "End this patrol?", message: "It is marked completed and removed from live monitoring.", action: "End patrol" })
    if (ok) run("end", () => patrolsAPI.end(patrol.id), "Patrol completed")
  }

  const acknowledge = (a: Alert) =>
    run(
      `ack-${a.id}`,
      async () => {
        await alertsAPI.acknowledge(a.id)
        setData((d) => (d ? { ...d, alerts: d.alerts.filter((x) => x.id !== a.id) } : d))
      },
      "Alert acknowledged",
    )

  const firstName = (user?.name || "").split(" ")[0]

  return (
    <Screen refreshing={loading && !!data} onRefresh={reload}>
      <Row style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
        <View style={{ flex: 1, gap: 2 }}>
          <H1>{firstName ? `Hello, ${firstName}` : "Your shift"}</H1>
          <Body subtle>{patrol ? `${patrol.patrolNumber} · ${patrol.zone?.name ?? "No zone"}` : "No active patrol assigned"}</Body>
        </View>
        <Button label="Sign out" icon="log-out-outline" onPress={signOut} />
      </Row>

      <Button label="SOS: send emergency alert" variant="danger" icon="alert-circle" big loading={busy === "sos"} onPress={sendSOS} />

      {error && !data ? (
        <ErrorState message={error} onRetry={reload} />
      ) : !data ? (
        <Loading />
      ) : !patrol ? (
        <Card>
          <EmptyState
            icon="navigate-outline"
            title="No active patrol"
            description={`You have completed ${data.completed} patrol${data.completed === 1 ? "" : "s"}. The command center assigns new ones here.`}
          />
        </Card>
      ) : (
        <>
          <Card>
            <Row style={{ justifyContent: "space-between" }}>
              <H2>Current patrol</H2>
              <Badge label={titleCase(patrol.status)} color={patrol.status === "ACTIVE" ? t.success : t.warning} />
            </Row>
            <View style={{ gap: 6 }}>
              <Row style={{ justifyContent: "space-between" }}>
                <Body subtle>Stops visited</Body>
                <Body bold>
                  {done} of {total}
                </Body>
              </Row>
              <Progress value={total ? (done / total) * 100 : 0} color={done >= total && total ? t.success : t.accent} />
            </View>
            {next ? (
              <Card muted>
                <Row>
                  <Ionicons name="location" size={18} color={t.accent} />
                  <Body bold style={{ flex: 1 }}>
                    Next: {next.name ?? `Stop ${done + 1}`}
                  </Body>
                </Row>
                {next.detail ? <Body subtle>{next.detail}</Body> : null}
                <Button label="Open the route map" icon="map-outline" onPress={() => router.navigate("/route")} />
              </Card>
            ) : total > 0 ? (
              <Body>All stops visited. End the patrol when your shift is over.</Body>
            ) : null}
            <View style={{ gap: 8 }}>
              {next ? (
                <Button
                  label="Check in at this stop"
                  variant="primary"
                  icon="flag"
                  loading={busy === "checkpoint"}
                  disabled={!!busy}
                  onPress={() => run("checkpoint", () => patrolsAPI.completeCheckpoint(patrol.id), "Stop recorded")}
                />
              ) : null}
              <Button label="Share my location" icon="locate" loading={busy === "location"} disabled={!!busy} onPress={shareLocation} />
              <Button label="End patrol" icon="stop-circle-outline" disabled={!!busy} loading={busy === "end"} onPress={endPatrol} />
            </View>
            <Body subtle>{patrol.lastLocationUpdate ? `Location last shared ${timeAgo(patrol.lastLocationUpdate)}.` : "You have not shared your location yet."}</Body>
          </Card>

          {data.timeline.length > 0 ? (
            <Card>
              <H2>Risk in {patrol.zone?.name ?? "your zone"} today</H2>
              {peakAhead ? (
                <Body subtle>
                  Highest in the next 6 hours: {peakAhead.time} ({peakAhead.risk_level.toLowerCase()}, {percent(peakAhead.combined_risk)}).
                </Body>
              ) : null}
              <RiskBars currentHour={hour} points={data.timeline.map((h) => ({ hour: h.hour, value: h.combined_risk, level: h.risk_level }))} />
              {nowRisk ? (
                <View style={{ gap: 10 }}>
                  <Row wrap>
                    <Body bold>Now</Body>
                    <LevelBadge level={nowRisk.risk_level} suffix={percent(nowRisk.combined_risk)} />
                  </Row>
                  {nowRisk.likely_crimes[0] ? (
                    <Body subtle>Watch for {nowRisk.likely_crimes.slice(0, 2).map((c) => c.crime.toLowerCase()).join(" and ")}.</Body>
                  ) : null}
                  <DriverList drivers={nowRisk.drivers} max={3} />
                  {nowRisk.basis ? <Body subtle style={{ fontStyle: "italic" }}>{nowRisk.basis}</Body> : null}
                </View>
              ) : null}
            </Card>
          ) : null}
        </>
      )}

      {data ? (
        <Card>
          <Row style={{ justifyContent: "space-between" }}>
            <H2>Open alerts</H2>
            <Button label="All alerts" onPress={() => router.navigate("/alerts")} />
          </Row>
          {data.alerts.length === 0 ? (
            <EmptyState icon="notifications-off-outline" title="No open alerts" />
          ) : (
            data.alerts.slice(0, 5).map((a) => (
              <View key={a.id} style={{ gap: 6, borderTopWidth: 1, borderTopColor: t.border, paddingTop: 10 }}>
                <Body>{a.message}</Body>
                <Row wrap>
                  <Badge label={titleCase(a.priority)} color={levelColor(a.priority, t)} />
                  <Body subtle>
                    {titleCase(a.type)} · {timeAgo(a.createdAt)}
                  </Body>
                </Row>
                <Button label="Acknowledge" loading={busy === `ack-${a.id}`} disabled={!!busy} onPress={() => acknowledge(a)} />
              </View>
            ))
          )}
        </Card>
      ) : null}
    </Screen>
  )
}
