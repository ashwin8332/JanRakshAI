"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { AlertTriangle, Car, Maximize, MessageSquare, Minimize, Navigation, Phone, RefreshCw, Send, Signal, Video } from "lucide-react"
import { VStack, HStack } from "@astryxdesign/core/Stack"
import { Grid, GridSpan } from "@astryxdesign/core/Grid"
import { Card } from "@astryxdesign/core/Card"
import { Heading, Text } from "@astryxdesign/core/Text"
import { Button } from "@astryxdesign/core/Button"
import { IconButton } from "@astryxdesign/core/IconButton"
import { Icon } from "@astryxdesign/core/Icon"
import { List, ListItem } from "@astryxdesign/core/List"
import { Token } from "@astryxdesign/core/Token"
import { StatusDot } from "@astryxdesign/core/StatusDot"
import { MetadataList, MetadataListItem } from "@astryxdesign/core/MetadataList"
import { Dialog, DialogHeader } from "@astryxdesign/core/Dialog"
import { AlertDialog } from "@astryxdesign/core/AlertDialog"
import { Selector } from "@astryxdesign/core/Selector"
import { TextArea } from "@astryxdesign/core/TextArea"
import { Link } from "@astryxdesign/core/Link"
import CityMap, { type MapMarker } from "@/components/city-map"
import { PATROL_LEGEND, patrolMapLayers } from "@/components/patrol-details-dialog"
import { EmptyState, ErrorState, ListSkeleton, Page, PageSection } from "@/components/page-states"
import { alertsAPI, errorMessage, patrolsAPI } from "@/lib/api"
import { timeAgo, titleCase } from "@/lib/format"
import { toast } from "@/lib/notify"
import type { Patrol } from "@/app/api/index"

const POLL_MS = 30_000
const isRecording = (p: Patrol) => p.bodycamStatus === "RECORDING"
const SIGNAL: Record<string, "success" | "warning" | "error" | "neutral"> = { STRONG: "success", MEDIUM: "warning", WEAK: "error" }

export default function LiveMonitoring() {
  const [patrols, setPatrols] = useState<Patrol[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [updatedAt, setUpdatedAt] = useState<string | null>(null)
  const [fullscreen, setFullscreen] = useState(false)
  const [message, setMessage] = useState<{ target: "all" | "selected"; text: string; priority: string } | null>(null)
  const [sending, setSending] = useState(false)
  const [confirm, setConfirm] = useState<"selected" | "all" | null>(null)
  const mapBoxRef = useRef<HTMLElement>(null)

  const load = useCallback(async () => {
    try {
      setLoading(true)
      const data: Patrol[] = await patrolsAPI.getActive()
      setPatrols(data)
      setSelectedId((cur) => (cur && data.some((p) => p.id === cur) ? cur : data[0]?.id ?? null))
      setError(null)
      setUpdatedAt(new Date().toISOString())
    } catch (err) {
      setError(errorMessage(err, "Could not load active patrols."))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
    const id = setInterval(() => document.visibilityState === "visible" && load(), POLL_MS)
    return () => clearInterval(id)
  }, [load])

  useEffect(() => {
    const onChange = () => setFullscreen(!!mapBoxRef.current && document.fullscreenElement === mapBoxRef.current)
    document.addEventListener("fullscreenchange", onChange)
    return () => document.removeEventListener("fullscreenchange", onChange)
  }, [])

  const selected = patrols.find((p) => p.id === selectedId) ?? null
  const lead = selected?.leadOfficer ?? selected?.officers.find((o) => o.id === selected?.leadOfficerId) ?? null
  const phone = lead?.phone || selected?.officers.find((o) => o.phone)?.phone || null

  const layers = useMemo(() => {
    const base = patrolMapLayers(selected)
    const others: MapMarker[] = patrols
      .filter((p) => p.id !== selected?.id && p.currentLat != null && p.currentLng != null)
      .map((p) => ({
        id: `unit-${p.id}`,
        position: [p.currentLat as number, p.currentLng as number],
        color: isRecording(p) ? "#22c55e" : "#64748b",
        radius: 9,
        tooltip: p.patrolNumber,
        onClick: () => setSelectedId(p.id),
        popup: { title: p.patrolNumber, subtitle: p.zone?.name ?? "No zone", rows: [["Body-cam", titleCase(p.bodycamStatus)], ["Updated", timeAgo(p.lastLocationUpdate)]] as [string, string][] },
      }))
    return { ...base, markers: [...base.markers, ...others] }
  }, [patrols, selected])

  const tracked = patrols.filter((p) => p.currentLat != null && p.currentLng != null).length
  const recording = patrols.filter(isRecording).length

  const toggleFullscreen = async () => {
    const el = mapBoxRef.current
    if (!el) return
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else if (el.requestFullscreen) await el.requestFullscreen()
      else toast.error("Full screen is not supported in this browser.")
    } catch {
      toast.error("Full screen is not available here.")
    }
  }

  const sendAlert = async (target: "selected" | "all") => {
    try {
      if (target === "selected" && selected) {
        await alertsAPI.createEmergency(`Control room alert for patrol ${selected.patrolNumber}: respond immediately`, selected.id, selected.zoneId || undefined)
        toast.success(`Emergency alert sent to ${selected.patrolNumber}`)
      } else {
        await alertsAPI.createEmergency("Emergency alert to all patrols from the control room")
        toast.success("Emergency alert sent to all patrols")
      }
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setConfirm(null)
    }
  }

  const sendMessage = async () => {
    if (!message) return
    const text = message.text.trim()
    if (text.length < 3) return
    setSending(true)
    try {
      const toSelected = message.target === "selected" && selected
      await alertsAPI.create({
        type: "PATROL",
        priority: message.priority,
        message: toSelected ? `[${selected.patrolNumber}] ${text}` : `[All patrols] ${text}`,
        patrolId: toSelected ? selected.id : undefined,
        zoneId: toSelected ? selected.zoneId || undefined : undefined,
        metadata: { source: "monitoring", broadcast: !toSelected },
      })
      toast.success(toSelected ? `Message sent to ${selected.patrolNumber}` : "Message broadcast to all patrols")
      setMessage(null)
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setSending(false)
    }
  }

  return (
    <Page
      title="Live monitoring"
      description={`Active patrols, positions and body-cam status${updatedAt ? `, updated ${timeAgo(updatedAt)}` : ""}.`}
      actions={
        <>
          <Token label={`${recording} recording`} color={recording ? "red" : "gray"} size="sm" icon={<Icon icon={Video} size="xsm" />} />
          <Token label={`${tracked} of ${patrols.length} tracked`} size="sm" icon={<Icon icon={Navigation} size="xsm" />} />
          <Button label="Refresh" variant="secondary" size="sm" icon={<Icon icon={RefreshCw} size="sm" />} isLoading={loading && patrols.length > 0} onClick={load} />
        </>
      }
    >
      {error && !patrols.length ? (
        <ErrorState message={error} onRetry={load} />
      ) : loading && !patrols.length ? (
        <ListSkeleton rows={5} />
      ) : (
        <Grid columns={1} gap={6} className="lg:grid-cols-3">
          <GridSpan className="lg:col-span-2">
            <Card padding={0}>
              <VStack gap={0}>
                <VStack gap={0} ref={mapBoxRef} className="relative bg-body">
                  <CityMap
                    className={fullscreen ? "h-dvh rounded-none border-0" : "h-[380px] rounded-none border-0 sm:h-[460px]"}
                    markers={layers.markers}
                    polylines={layers.polylines}
                    polygons={layers.polygons}
                    fitToData
                    ariaLabel="Active patrol locations"
                    legend={{
                      ...PATROL_LEGEND,
                      items: [
                        ...(PATROL_LEGEND.items ?? []),
                        { color: "#22c55e", label: "Other unit, recording" },
                        { color: "#64748b", label: "Other unit" },
                      ],
                      note: "Route and stops are for the selected patrol.",
                    }}
                  />
                  <IconButton
                    label={fullscreen ? "Exit full screen" : "Full screen map"}
                    variant="secondary"
                    icon={<Icon icon={fullscreen ? Minimize : Maximize} size="sm" />}
                    onClick={toggleFullscreen}
                    className="absolute right-3 top-3 z-[1000]"
                  />
                </VStack>
                <HStack gap={3} hAlign="between" vAlign="center" wrap="wrap" padding={4}>
                  {selected ? (
                    <VStack gap={0.5}>
                      <HStack gap={2} vAlign="center">
                        <Text type="label">{selected.patrolNumber}</Text>
                        <Token label={isRecording(selected) ? "Recording" : `Body-cam ${titleCase(selected.bodycamStatus).toLowerCase()}`} color={isRecording(selected) ? "red" : "gray"} size="sm" />
                      </HStack>
                      <Text type="supporting">
                        {selected.zone?.name ?? "No zone"} · {selected.lastLocationUpdate ? `position ${timeAgo(selected.lastLocationUpdate)}` : "location not shared yet"}
                      </Text>
                    </VStack>
                  ) : (
                    <Text type="supporting">Select a patrol to see its route.</Text>
                  )}
                  <HStack gap={2} wrap="wrap">
                    <Button label="Message" variant="secondary" size="sm" icon={<Icon icon={MessageSquare} size="sm" />} isDisabled={!selected} onClick={() => setMessage({ target: "selected", text: "", priority: "MEDIUM" })} />
                    <Button
                      label="Call"
                      variant="secondary"
                      size="sm"
                      icon={<Icon icon={Phone} size="sm" />}
                      href={phone ? `tel:${phone.replace(/[^\d+]/g, "")}` : undefined}
                      isDisabled={!phone}
                      tooltip={phone ? `Call ${lead?.name ?? "the lead officer"}` : "No phone number on file for this unit"}
                    />
                    <Button label="Alert" variant="destructive" size="sm" icon={<Icon icon={AlertTriangle} size="sm" />} isDisabled={!selected} onClick={() => setConfirm("selected")} />
                  </HStack>
                </HStack>
              </VStack>
            </Card>
          </GridSpan>

          <VStack gap={4}>
            <Card>
              <PageSection title={`Active patrols (${patrols.length})`}>
                {patrols.length === 0 ? (
                  <EmptyState icon={Car} title="No active patrols" description="Plan patrols from the AI forecast." action={<Link href="/admin/patrols">Plan patrols</Link>} />
                ) : (
                  <List hasDividers edge="flush" density="compact">
                    {patrols.map((p) => (
                      <ListItem
                        key={p.id}
                        isSelected={p.id === selectedId}
                        onClick={() => setSelectedId(p.id)}
                        startContent={<StatusDot variant={isRecording(p) ? "error" : p.currentLat != null ? "success" : "neutral"} label={isRecording(p) ? "Recording" : p.currentLat != null ? "Tracked" : "No location"} isPulsing={isRecording(p)} />}
                        label={p.patrolNumber}
                        description={`${p.zone?.name ?? "No zone"} · ${p.currentLat != null ? `seen ${timeAgo(p.lastLocationUpdate)}` : "no location yet"}`}
                        endContent={<Text type="supporting" hasTabularNumbers>{p.completedCheckpoints}/{p.totalCheckpoints || 0}</Text>}
                      />
                    ))}
                  </List>
                )}
              </PageSection>
            </Card>

            <Card>
              <PageSection title="Quick actions">
                <VStack gap={2}>
                  <Button label="Broadcast message" variant="secondary" width="100%" icon={<Icon icon={Send} size="sm" />} onClick={() => setMessage({ target: "all", text: "", priority: "MEDIUM" })} />
                  <Button label="Emergency alert to all" variant="destructive" width="100%" icon={<Icon icon={AlertTriangle} size="sm" />} onClick={() => setConfirm("all")} />
                </VStack>
              </PageSection>
            </Card>

            {selected && (
              <Card>
                <PageSection title="Patrol details">
                  <MetadataList>
                    <MetadataListItem label="Zone">{selected.zone?.name ?? "No zone"}</MetadataListItem>
                    <MetadataListItem label="Started">{timeAgo(selected.startTime)}</MetadataListItem>
                    <MetadataListItem label="Signal">
                      <HStack gap={1.5} vAlign="center">
                        <StatusDot variant={SIGNAL[selected.signalStrength] ?? "neutral"} label={`Signal ${selected.signalStrength}`} />
                        <Text type="body">{titleCase(selected.signalStrength)}</Text>
                      </HStack>
                    </MetadataListItem>
                    <MetadataListItem label="Stops">{selected.completedCheckpoints} of {selected.totalCheckpoints || 0}</MetadataListItem>
                  </MetadataList>
                  <VStack gap={1}>
                    <Text type="label">Officers on duty</Text>
                    {selected.officers.length === 0 ? (
                      <Text type="supporting">No officers assigned.</Text>
                    ) : (
                      selected.officers.map((o) => (
                        <HStack key={o.id} gap={2} vAlign="center">
                          <Icon icon={Signal} size="xsm" color="secondary" />
                          <Text type="body">{o.name || o.email}</Text>
                          {o.id === selected.leadOfficerId && <Token label="Lead" size="sm" color="blue" />}
                        </HStack>
                      ))
                    )}
                  </VStack>
                </PageSection>
              </Card>
            )}
          </VStack>
        </Grid>
      )}

      <Dialog isOpen={!!message} onOpenChange={(o) => !o && !sending && setMessage(null)} width={480} purpose="form">
        {message && (
          <>
            <DialogHeader
              title={message.target === "selected" && selected ? `Message ${selected.patrolNumber}` : "Broadcast to all patrols"}
              subtitle="It appears in the officers' alert feed."
              onOpenChange={(o) => !o && setMessage(null)}
            />
            <VStack gap={4}>
              <Selector label="Priority" value={message.priority} onChange={(v) => setMessage({ ...message, priority: v })} options={[{ value: "LOW", label: "Low" }, { value: "MEDIUM", label: "Medium" }, { value: "HIGH", label: "High" }]} />
              <TextArea
                label="Message"
                value={message.text}
                onChange={(v) => setMessage({ ...message, text: v })}
                rows={4}
                maxLength={500}
                hasAutoFocus
                placeholder="e.g. Increase visibility near the station exit until 22:00."
              />
              <HStack gap={2} hAlign="end">
                <Button label="Cancel" variant="secondary" onClick={() => setMessage(null)} />
                <Button label="Send" variant="primary" icon={<Icon icon={Send} size="sm" />} isLoading={sending} isDisabled={message.text.trim().length < 3} onClick={sendMessage} />
              </HStack>
            </VStack>
          </>
        )}
      </Dialog>

      <AlertDialog
        isOpen={!!confirm}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={confirm === "all" ? "Send an emergency alert to all patrols?" : `Send an emergency alert to ${selected?.patrolNumber ?? "this patrol"}?`}
        description="Officers are told to respond immediately. Use it only for emergencies."
        actionLabel="Send alert"
        actionVariant="destructive"
        onAction={() => confirm && sendAlert(confirm)}
      />
    </Page>
  )
}
