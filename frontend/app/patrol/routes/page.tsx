"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { Flag, LocateFixed, Navigation, RefreshCw } from "lucide-react"
import { VStack, HStack } from "@astryxdesign/core/Stack"
import { Card } from "@astryxdesign/core/Card"
import { Heading, Text } from "@astryxdesign/core/Text"
import { Button } from "@astryxdesign/core/Button"
import { Icon } from "@astryxdesign/core/Icon"
import { ProgressBar } from "@astryxdesign/core/ProgressBar"
import { List, ListItem } from "@astryxdesign/core/List"
import { Token } from "@astryxdesign/core/Token"
import CityMap, { type LatLng } from "@/components/city-map"
import { PATROL_LEGEND, patrolMapLayers } from "@/components/patrol-details-dialog"
import { BasisNote, DriverList, EmptyState, ErrorState, LevelToken, ListSkeleton, Page, PageSection, StatusToken, type Driver } from "@/components/page-states"
import { RiskTimeline } from "@/components/risk-timeline"
import { errorMessage, patrolsAPI, predictionsAPI } from "@/lib/api"
import { getSession } from "@/lib/auth"
import { percent, timeAgo } from "@/lib/format"
import { toast } from "@/lib/notify"
import type { Patrol } from "@/app/api/index"
import type { LikelyCrime } from "@/types/ai"

interface Stop {
  name?: string
  detail?: string
  lat: number
  lng: number
}

interface TimelineHour {
  hour: number
  time: string
  risk_level: string
  combined_risk: number
  drivers: Driver[]
  likely_crimes: LikelyCrime[]
  basis: string
}

export default function PatrolRoute() {
  const [patrol, setPatrol] = useState<Patrol | null>(null)
  const [timeline, setTimeline] = useState<TimelineHour[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [focus, setFocus] = useState<{ position: LatLng; zoom?: number } | null>(null)
  const hour = new Date().getHours()

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const mine: Patrol[] = await patrolsAPI.getMine()
      let active = mine.find((p) => p.status === "ACTIVE" || p.status === "PAUSED") ?? null
      if (!active && getSession()?.user.role === "ADMIN") active = ((await patrolsAPI.getActive()) as Patrol[])[0] ?? null
      setPatrol(active)
      if (active?.zoneId) {
        try {
          setTimeline((await predictionsAPI.getZoneTimeline(active.zoneId)).timeline)
        } catch {
          setTimeline([])
        }
      }
    } catch (err) {
      setError(errorMessage(err, "Could not load your route."))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const layers = useMemo(() => patrolMapLayers(patrol), [patrol])
  const stops = ((patrol?.checkpoints ?? []) as Stop[]).filter((s) => Number.isFinite(s.lat) && Number.isFinite(s.lng))
  const done = patrol?.completedCheckpoints ?? 0
  const reasons = ((patrol?.routeData ?? {}) as { reasons?: string[] }).reasons ?? []
  const nowRisk = timeline.find((t) => t.hour === hour)

  const checkIn = async () => {
    if (!patrol) return
    setBusy("checkin")
    try {
      await patrolsAPI.completeCheckpoint(patrol.id)
      toast.success(`Checked in at ${stops[done]?.name ?? "the stop"}`)
      await load()
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setBusy(null)
    }
  }

  const shareLocation = () => {
    if (!patrol) return
    if (!("geolocation" in navigator)) return toast.error("Location is not available on this device.")
    setBusy("loc")
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          await patrolsAPI.updateLocation(patrol.id, pos.coords.latitude, pos.coords.longitude)
          setFocus({ position: [pos.coords.latitude, pos.coords.longitude], zoom: 17 })
          toast.success("Location shared with the command center")
          load()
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

  return (
    <Page
      title="Route"
      description={patrol ? `${patrol.patrolNumber} · ${patrol.zone?.name ?? "No zone"}` : "Your patrol route and stops."}
      actions={<Button label="Refresh" variant="secondary" size="sm" icon={<Icon icon={RefreshCw} size="sm" />} isLoading={loading && !!patrol} onClick={load} />}
    >
      {error && !patrol ? (
        <ErrorState message={error} onRetry={load} />
      ) : loading && !patrol ? (
        <ListSkeleton rows={5} />
      ) : !patrol ? (
        <EmptyState icon={Navigation} title="No active patrol" description="When the command center assigns you a patrol, its route and stops appear here." />
      ) : (
        <>
          <Card padding={0}>
            <VStack gap={0}>
              <CityMap className="h-[360px] rounded-none border-0 sm:h-[440px]" markers={layers.markers} polylines={layers.polylines} polygons={layers.polygons} focus={focus} fitToData={!focus} ariaLabel="Your patrol route" legend={PATROL_LEGEND} />
              <VStack gap={3} padding={4}>
                <HStack gap={2} hAlign="between" vAlign="center" wrap="wrap">
                  <HStack gap={2} vAlign="center"><StatusToken status={patrol.status} /><Text type="supporting">{patrol.lastLocationUpdate ? `Location shared ${timeAgo(patrol.lastLocationUpdate)}` : "Location not shared yet"}</Text></HStack>
                  <Text type="label" hasTabularNumbers>{done} of {stops.length} stops</Text>
                </HStack>
                <ProgressBar label="Stops visited" isLabelHidden value={stops.length ? (done / stops.length) * 100 : 0} />
                <HStack gap={2} wrap="wrap">
                  <Button label={done < stops.length ? `Check in at stop ${done + 1}` : "All stops visited"} variant="primary" icon={<Icon icon={Flag} size="sm" />} isLoading={busy === "checkin"} isDisabled={done >= stops.length || !!busy} onClick={checkIn} />
                  <Button label="Share my location" variant="secondary" icon={<Icon icon={LocateFixed} size="sm" />} isLoading={busy === "loc"} isDisabled={!!busy} onClick={shareLocation} />
                </HStack>
              </VStack>
            </VStack>
          </Card>

          <Card>
            <PageSection title="Stops" description="In walking order. Select a stop to show it on the map.">
              {stops.length === 0 ? (
                <Text type="supporting">This patrol has no stops.</Text>
              ) : (
                <List listStyle="decimal" hasDividers edge="flush">
                  {stops.map((s, i) => (
                    <ListItem
                      key={i}
                      onClick={() => setFocus({ position: [s.lat, s.lng], zoom: 18 })}
                      label={s.name ?? `Stop ${i + 1}`}
                      description={s.detail}
                      endContent={i < done ? <Token label="Visited" color="green" size="sm" /> : i === done ? <Token label="Next" color="blue" size="sm" /> : <Token label="Pending" size="sm" />}
                    />
                  ))}
                </List>
              )}
            </PageSection>
          </Card>

          {reasons.length > 0 && (
            <Card>
              <PageSection title="Why this route">
                <List listStyle="disc" density="compact" edge="flush">
                  {reasons.map((r, i) => <ListItem key={i} label={<Text type="body">{r}</Text>} />)}
                </List>
              </PageSection>
            </Card>
          )}

          {timeline.length > 0 && (
            <Card>
              <PageSection title={`Risk in ${patrol.zone?.name ?? "your zone"} today`}>
                <RiskTimeline label="Risk by hour" currentHour={hour} points={timeline.map((t) => ({ hour: t.hour, value: t.combined_risk, level: t.risk_level }))} />
                {nowRisk && (
                  <VStack gap={2}>
                    <HStack gap={2} vAlign="center" wrap="wrap">
                      <Heading level={4}>Now</Heading>
                      <LevelToken level={nowRisk.risk_level} suffix={percent(nowRisk.combined_risk)} />
                    </HStack>
                    <DriverList drivers={nowRisk.drivers} max={4} dense />
                    <BasisNote>{nowRisk.basis}</BasisNote>
                  </VStack>
                )}
              </PageSection>
            </Card>
          )}
        </>
      )}
    </Page>
  )
}
