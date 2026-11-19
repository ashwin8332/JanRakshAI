"use client"

import React, { useMemo, useState } from "react"
import { Bell, Flag, LocateFixed, MapPin, Navigation, Siren } from "lucide-react"
import { VStack, HStack } from "@astryxdesign/core/Stack"
import { Card } from "@astryxdesign/core/Card"
import { Heading, Text } from "@astryxdesign/core/Text"
import { Button } from "@astryxdesign/core/Button"
import { Icon } from "@astryxdesign/core/Icon"
import { ProgressBar } from "@astryxdesign/core/ProgressBar"
import { List, ListItem } from "@astryxdesign/core/List"
import { AlertDialog } from "@astryxdesign/core/AlertDialog"
import { Token } from "@astryxdesign/core/Token"
import { Link } from "@astryxdesign/core/Link"
import { BasisNote, DriverList, EmptyState, ErrorState, LevelToken, ListSkeleton, PageSection, StatusToken, type Driver } from "@/components/page-states"
import { RiskTimeline } from "@/components/risk-timeline"
import { alertsAPI, errorMessage, patrolsAPI, predictionsAPI } from "@/lib/api"
import { useSession } from "@/lib/auth"
import { percent, timeAgo, titleCase } from "@/lib/format"
import { toast } from "@/lib/notify"
import { useApi } from "@/lib/use-api"
import type { Alert, Patrol } from "@/app/api/index"
import type { LikelyCrime } from "@/types/ai"

interface TimelineHour {
  hour: number
  time: string
  risk_level: string
  combined_risk: number
  predicted_category: string
  drivers: Driver[]
  likely_crimes: LikelyCrime[]
  basis: string
}

interface Checkpoint {
  name?: string
  detail?: string
}

async function loadPatrolHome() {
  const [mine, alerts] = await Promise.all([patrolsAPI.getMine() as Promise<Patrol[]>, alertsAPI.getUnacknowledged() as Promise<Alert[]>])
  const current = mine.find((p) => p.status === "ACTIVE" || p.status === "PAUSED") ?? null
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

const PRIORITY_COLOR: Record<string, "red" | "orange" | "yellow" | "gray"> = { CRITICAL: "red", HIGH: "orange", MEDIUM: "yellow", LOW: "gray" }

export default function PatrolDashboard() {
  const session = useSession()
  const { data, error, loading, reload, setData } = useApi(loadPatrolHome, [], { pollMs: 60_000 })
  const [busy, setBusy] = useState<string | null>(null)
  const [confirm, setConfirm] = useState<"sos" | "end" | null>(null)

  const patrol = data?.current ?? null
  const done = patrol?.completedCheckpoints ?? 0
  const total = patrol?.totalCheckpoints ?? 0
  const stops = (patrol?.checkpoints ?? []) as Checkpoint[]
  const next = done < stops.length ? stops[done] : null
  const hour = new Date().getHours()
  const nowRisk = data?.timeline.find((t) => t.hour === hour)
  const peakAhead = useMemo(() => {
    const tl = data?.timeline ?? []
    const window = Array.from({ length: 6 }, (_, i) => tl.find((t) => t.hour === (hour + i) % 24)).filter(Boolean) as TimelineHour[]
    return window.reduce<TimelineHour | null>((a, b) => (!a || b.combined_risk > a.combined_risk ? b : a), null)
  }, [data?.timeline, hour])

  const run = async (key: string, action: () => Promise<unknown>, success: string) => {
    setBusy(key)
    try {
      await action()
      toast.success(success)
      await reload()
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setBusy(null)
    }
  }

  const shareLocation = () => {
    if (!patrol) return
    if (!("geolocation" in navigator)) return toast.error("Location is not available on this device.")
    setBusy("location")
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          await patrolsAPI.updateLocation(patrol.id, pos.coords.latitude, pos.coords.longitude)
          toast.success("Location shared with the command center")
        } catch (err) {
          toast.error(errorMessage(err))
        } finally {
          setBusy(null)
        }
      },
      () => {
        toast.error("Could not get your location. Allow location access and try again.")
        setBusy(null)
      },
      { enableHighAccuracy: true, timeout: 10_000 },
    )
  }

  const sendSOS = () =>
    run(
      "sos",
      () => alertsAPI.createEmergency(`SOS from ${session?.user.name || session?.user.email || "patrol unit"}${patrol ? ` (${patrol.patrolNumber})` : ""}`, patrol?.id, patrol?.zoneId),
      "Emergency alert sent to the command center",
    )

  const acknowledge = (alert: Alert) =>
    run(`ack-${alert.id}`, async () => {
      await alertsAPI.acknowledge(alert.id)
      setData((d) => (d ? { ...d, alerts: d.alerts.filter((a) => a.id !== alert.id) } : d))
    }, "Alert acknowledged")

  const firstName = (session?.user.name || "").split(" ")[0]

  return (
    <VStack gap={5} className="mx-auto w-full max-w-3xl p-4 lg:p-6">
      <VStack gap={1}>
        <Heading level={1}>{firstName ? `Hello, ${firstName}` : "Your shift"}</Heading>
        <Text type="supporting">{patrol ? `${patrol.patrolNumber} · ${patrol.zone?.name ?? "No zone"}` : "No active patrol assigned"}</Text>
      </VStack>

      <Button label="SOS: send emergency alert" variant="destructive" size="lg" width="100%" icon={<Icon icon={Siren} size="md" />} isLoading={busy === "sos"} onClick={() => setConfirm("sos")} />

      {error && !data ? (
        <ErrorState message={error} onRetry={reload} />
      ) : !data ? (
        <ListSkeleton rows={4} />
      ) : !patrol ? (
        <Card>
          <EmptyState icon={Navigation} title="No active patrol" description={`You have completed ${data.completed} patrol${data.completed === 1 ? "" : "s"}. The command center assigns new ones here.`} />
        </Card>
      ) : (
        <>
          <Card>
            <VStack gap={4}>
              <HStack gap={2} hAlign="between" vAlign="center" wrap="wrap">
                <Heading level={3}>Current patrol</Heading>
                <StatusToken status={patrol.status} />
              </HStack>
              <VStack gap={1}>
                <HStack hAlign="between"><Text type="supporting">Stops visited</Text><Text type="label" hasTabularNumbers>{done} of {total}</Text></HStack>
                <ProgressBar label="Stops visited" isLabelHidden value={total ? (done / total) * 100 : 0} variant={done >= total && total ? "success" : "accent"} />
              </VStack>
              {next ? (
                <Card variant="muted">
                  <VStack gap={1}>
                    <HStack gap={2} vAlign="center"><Icon icon={MapPin} size="sm" color="accent" /><Text type="label">Next: {next.name ?? `Stop ${done + 1}`}</Text></HStack>
                    {next.detail && <Text type="supporting">{next.detail}</Text>}
                    <Link href="/patrol/routes">Open the route map</Link>
                  </VStack>
                </Card>
              ) : total > 0 ? (
                <Text type="body">All stops visited. End the patrol when your shift is over.</Text>
              ) : null}
              <HStack gap={2} wrap="wrap">
                {next && <Button label="Check in at this stop" variant="primary" icon={<Icon icon={Flag} size="sm" />} isLoading={busy === "checkpoint"} isDisabled={!!busy} onClick={() => run("checkpoint", () => patrolsAPI.completeCheckpoint(patrol.id), "Stop recorded")} />}
                <Button label="Share location" variant="secondary" icon={<Icon icon={LocateFixed} size="sm" />} isLoading={busy === "location"} isDisabled={!!busy} onClick={shareLocation} />
                <Button label="End patrol" variant="secondary" isDisabled={!!busy} onClick={() => setConfirm("end")} />
              </HStack>
              <Text type="supporting">{patrol.lastLocationUpdate ? `Location last shared ${timeAgo(patrol.lastLocationUpdate)}.` : "You have not shared your location yet."}</Text>
            </VStack>
          </Card>

          {data.timeline.length > 0 && (
            <Card>
              <PageSection
                title={`Risk in ${patrol.zone?.name ?? "your zone"} today`}
                description={peakAhead ? `Highest in the next 6 hours: ${peakAhead.time} (${peakAhead.risk_level}, ${percent(peakAhead.combined_risk)}).` : undefined}
              >
                <RiskTimeline label="Risk by hour in your zone" currentHour={hour} points={data.timeline.map((t) => ({ hour: t.hour, value: t.combined_risk, level: t.risk_level }))} />
                {nowRisk && (
                  <VStack gap={2}>
                    <HStack gap={2} vAlign="center" wrap="wrap">
                      <Text type="label">Now</Text>
                      <LevelToken level={nowRisk.risk_level} suffix={percent(nowRisk.combined_risk)} />
                      {nowRisk.likely_crimes[0] && <Text type="supporting">Watch for {nowRisk.likely_crimes.slice(0, 2).map((c) => c.crime.toLowerCase()).join(" and ")}</Text>}
                    </HStack>
                    <DriverList drivers={nowRisk.drivers} max={3} dense />
                    <BasisNote>{nowRisk.basis}</BasisNote>
                  </VStack>
                )}
              </PageSection>
            </Card>
          )}
        </>
      )}

      {data && (
        <Card>
          <PageSection title="Open alerts" actions={<Link href="/patrol/alerts">All alerts</Link>}>
            {data.alerts.length === 0 ? (
              <EmptyState icon={Bell} title="No open alerts" />
            ) : (
              <List hasDividers edge="flush" density="compact">
                {data.alerts.slice(0, 5).map((a) => (
                  <ListItem
                    key={a.id}
                    align="first-line"
                    label={<Text type="body">{a.message}</Text>}
                    description={`${titleCase(a.type)} · ${timeAgo(a.createdAt)}`}
                    endContent={
                      <HStack gap={2} vAlign="center">
                        <Token label={titleCase(a.priority)} color={PRIORITY_COLOR[a.priority] ?? "gray"} size="sm" />
                        <Button label="Acknowledge" variant="secondary" size="sm" isLoading={busy === `ack-${a.id}`} isDisabled={!!busy} onClick={() => acknowledge(a)} />
                      </HStack>
                    }
                  />
                ))}
              </List>
            )}
          </PageSection>
        </Card>
      )}

      <AlertDialog
        isOpen={!!confirm}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={confirm === "sos" ? "Send an emergency alert?" : "End this patrol?"}
        description={confirm === "sos" ? "The command center is alerted immediately with your patrol and zone." : "It is marked completed and removed from live monitoring."}
        actionLabel={confirm === "sos" ? "Send SOS" : "End patrol"}
        actionVariant={confirm === "sos" ? "destructive" : "primary"}
        onAction={() => {
          const c = confirm
          setConfirm(null)
          if (c === "sos") sendSOS()
          else if (c === "end" && patrol) run("end", () => patrolsAPI.end(patrol.id), "Patrol completed")
        }}
      />
      {loading && !data && null}
    </VStack>
  )
}
