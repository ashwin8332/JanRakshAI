"use client"

import React, { useMemo } from "react"
import { AlertTriangle, Bell, Car, FileText, RefreshCw, ShieldAlert, Users } from "lucide-react"
import { VStack, HStack } from "@astryxdesign/core/Stack"
import { Grid } from "@astryxdesign/core/Grid"
import { Card } from "@astryxdesign/core/Card"
import { Heading, Text } from "@astryxdesign/core/Text"
import { Button } from "@astryxdesign/core/Button"
import { Banner } from "@astryxdesign/core/Banner"
import { Icon } from "@astryxdesign/core/Icon"
import { Link } from "@astryxdesign/core/Link"
import { List, ListItem } from "@astryxdesign/core/List"
import { Token } from "@astryxdesign/core/Token"
import CityMap, { type HeatPoint, type MapPolygon, RISK_LEGEND, riskColor, zonePoints } from "@/components/city-map"
import { EmptyState, ErrorState, LevelToken, ListSkeleton, Page, PageSection, StatCard, CardsSkeleton } from "@/components/page-states"
import { alertsAPI, crowdAPI, firsAPI, hotspotsAPI, patrolsAPI, predictionsAPI, zonesAPI } from "@/lib/api"
import { percent, timeAgo, titleCase } from "@/lib/format"
import { useApi } from "@/lib/use-api"
import type { Alert, Patrol, Zone } from "@/app/api/index"
import type { CrowdEstimate, Outlook } from "@/types/ai"

interface DashboardData {
  zones: Zone[]
  activePatrols: Patrol[]
  firStats: { total: number; lastSevenDays: number; last24Hours: number; underInvestigation: number }
  alerts: Alert[]
  alertCounts: { unacknowledged: number }
  outlook: Outlook
  crowd: CrowdEstimate[]
  crimes: { latitude: number; longitude: number; severity: number }[]
}

async function loadDashboard(): Promise<DashboardData> {
  const [zones, activePatrols, firStats, alerts, alertCounts, outlook, crowd, crimes] = await Promise.all([
    zonesAPI.getAll(),
    patrolsAPI.getActive(),
    firsAPI.getStats(),
    alertsAPI.getAll({ acknowledged: false, limit: 5 }),
    alertsAPI.getCounts(),
    predictionsAPI.getOutlook(4, 6),
    crowdAPI.getCurrentAll(),
    hotspotsAPI.getCrimes(1500).catch(() => []),
  ])
  return { zones, activePatrols, firStats, alerts, alertCounts, outlook, crowd, crimes }
}

const PRIORITY_COLOR: Record<string, "red" | "orange" | "yellow" | "gray"> = {
  CRITICAL: "red",
  HIGH: "orange",
  MEDIUM: "yellow",
  LOW: "gray",
}

export default function AdminDashboard() {
  const { data, error, loading, updatedAt, reload } = useApi(loadDashboard, [], { pollMs: 60_000 })

  const zoneRisk = (z: Zone) => z.riskScore ?? z.riskBase ?? 0
  const heat: HeatPoint[] = useMemo(
    () => (data?.crimes ?? []).map((c) => [c.latitude, c.longitude, Math.min(1, (c.severity || 1) / 4)]),
    [data?.crimes],
  )
  const polygons: MapPolygon[] = useMemo(
    () =>
      (data?.zones ?? []).map((z) => ({
        id: z.id,
        points: zonePoints(z.coords),
        color: riskColor(zoneRisk(z)),
        fillOpacity: 0.08,
        label: z.name,
        tooltip: `${z.name} · long-run risk ${percent(zoneRisk(z))}`,
      })),
    [data?.zones],
  )

  const outlook = data?.outlook
  const highNext = outlook?.zones.filter((z) => z.riskLevel === "High" || z.riskLevel === "Critical") ?? []
  const busiest = [...(data?.crowd ?? [])].sort((a, b) => b.density - a.density).slice(0, 4)

  return (
    <Page
      title="Command center"
      description="Where risk is heading in the next four hours, whether patrols cover it, and what is still open."
      actions={
        <>
          <Text type="supporting">{updatedAt ? `Updated ${timeAgo(updatedAt)}` : "Loading"}</Text>
          <Button label="Refresh" variant="secondary" size="sm" icon={<Icon icon={RefreshCw} size="sm" />} isLoading={loading && !!data} onClick={reload} />
        </>
      }
    >
      {error && !data ? (
        <ErrorState message={error} onRetry={reload} />
      ) : !data ? (
        <>
          <CardsSkeleton count={5} />
          <ListSkeleton rows={6} />
        </>
      ) : (
        <>
          {outlook && outlook.coverageGaps.length > 0 && (
            <Banner
              status="warning"
              title={`No active patrol in ${outlook.coverageGaps.join(", ")}`}
              description="These zones are forecast High or Critical in the next four hours."
              collapsible={false}
              endContent={<Button label="Plan patrols" variant="secondary" size="sm" href="/admin/patrols" />}
            />
          )}

          <Grid columns={{ minWidth: 150, repeat: "fit" }} gap={4}>
            <StatCard
              label="High risk, next 4 h"
              value={highNext.length}
              hint={highNext.length ? highNext.slice(0, 2).map((z) => z.zoneName).join(", ") : "No zone above Medium"}
              icon={ShieldAlert}
              tone={highNext.length ? "red" : "green"}
            />
            <StatCard
              label="Coverage gaps"
              value={outlook?.coverageGaps.length ?? 0}
              hint={outlook?.coverageGaps.length ? "High-risk zones without a patrol" : "Every high-risk zone is covered"}
              icon={AlertTriangle}
              tone={outlook?.coverageGaps.length ? "orange" : "green"}
            />
            <StatCard label="Active patrols" value={data.activePatrols.length} hint={`${new Set(data.activePatrols.flatMap((p) => p.officers.map((o) => o.id))).size} officers on duty`} icon={Car} tone="blue" />
            <StatCard label="Open alerts" value={data.alertCounts.unacknowledged} hint="Not yet acknowledged" icon={Bell} tone={data.alertCounts.unacknowledged ? "orange" : "default"} />
            <StatCard label="FIRs today" value={data.firStats.last24Hours} hint={`${data.firStats.lastSevenDays} this week, ${data.firStats.underInvestigation} under investigation`} icon={FileText} />
          </Grid>

          <Grid columns={{ minWidth: 380, repeat: "fit" }} gap={6}>
            <Card>
              <PageSection
                title="Next 4 hours"
                description={outlook ? `AI forecast, ${timeAgo(outlook.generatedAt)}. Select a zone for the full explanation.` : undefined}
                actions={<Link href="/admin/hotspots">All zones</Link>}
              >
                {!outlook?.zones.length ? (
                  <EmptyState icon={ShieldAlert} title="No forecast" description="Zones are seeded when the API starts." />
                ) : (
                  <List hasDividers edge="flush">
                    {outlook.zones.map((z) => (
                      <ListItem
                        key={z.zoneId}
                        href={`/admin/hotspots?zone=${z.zoneId}`}
                        align="first-line"
                        label={
                          <HStack gap={2} vAlign="center" wrap="wrap">
                            <Text type="label">{z.zoneName}</Text>
                            <LevelToken level={z.riskLevel} suffix={percent(z.combinedRisk)} />
                            <Text type="supporting">peaks {z.time}</Text>
                          </HStack>
                        }
                        description={
                          <Text type="supporting" maxLines={2}>
                            {z.likelyCrimes[0] ? `Most likely ${z.likelyCrimes[0].crime.toLowerCase()}. ` : ""}
                            {z.drivers.find((d) => d.effect === "up")?.detail ?? z.basis}
                          </Text>
                        }
                        endContent={
                          z.covered ? <Token label="Covered" color="green" size="sm" /> : <Token label="No patrol" color={z.riskLevel === "Critical" || z.riskLevel === "High" ? "red" : "gray"} size="sm" />
                        }
                      />
                    ))}
                  </List>
                )}
              </PageSection>
            </Card>

            <Card>
              <PageSection
                title="Crime heatmap"
                description="Past incidents weighted by severity, with zone outlines coloured by long-run risk."
                actions={<Link href="/admin/hotspots">Open map</Link>}
              >
                <CityMap
                  className="h-[340px] rounded-md"
                  heat={heat}
                  polygons={polygons}
                  fitToData
                  ariaLabel="City crime heatmap"
                  legend={{
                    title: "Map key",
                    heat: { low: "Few past incidents", high: "Many" },
                    items: RISK_LEGEND.map((r) => ({ ...r, label: `${r.label} risk zone`, shape: "area" as const })),
                    note: "Zoom in to see zone names.",
                  }}
                />
              </PageSection>
            </Card>
          </Grid>

          <Grid columns={{ minWidth: 380, repeat: "fit" }} gap={6}>
            <Card>
              <PageSection title="Open alerts" actions={<Link href="/admin/complaints">View all</Link>}>
                {data.alerts.length === 0 ? (
                  <EmptyState icon={Bell} title="No open alerts" description="Emergency, patrol and system alerts appear here until someone acknowledges them." />
                ) : (
                  <List hasDividers edge="flush" density="compact">
                    {data.alerts.map((a) => (
                      <ListItem
                        key={a.id}
                        align="first-line"
                        label={<Text type="body" maxLines={2}>{a.message}</Text>}
                        description={`${titleCase(a.type)} · ${timeAgo(a.createdAt)}`}
                        endContent={<Token label={titleCase(a.priority)} color={PRIORITY_COLOR[a.priority] ?? "gray"} size="sm" />}
                      />
                    ))}
                  </List>
                )}
              </PageSection>
            </Card>

            <Card>
              <PageSection title="Busiest right now" description="Share of each zone's comfortable capacity." actions={<Link href="/admin/crowd">Crowd forecast</Link>}>
                <List hasDividers edge="flush" density="compact">
                  {busiest.map((c) => (
                    <ListItem
                      key={c.zoneId}
                      align="first-line"
                      startContent={<Icon icon={Users} size="sm" color="secondary" />}
                      label={
                        <HStack gap={2} vAlign="center" wrap="wrap">
                          <Text type="label">{c.zoneName}</Text>
                          <LevelToken level={c.riskLevel} suffix={percent(c.density)} />
                        </HStack>
                      }
                      description={`About ${c.estimatedCount.toLocaleString("en-IN")} people. ${c.basis === "field" ? "From a field report." : c.basis === "event" ? `Event: ${c.events.join(", ")}.` : "Typical-day estimate."}`}
                    />
                  ))}
                </List>
              </PageSection>
            </Card>
          </Grid>

          <VStack gap={1}>
            <Heading level={4}>How these numbers are made</Heading>
            <Text type="supporting">
              Risk comes from the XGBoost model trained on 49,333 past incidents: how many incidents each zone has seen at that hour,
              the day, month and holidays, the likely crime types and their severity, and the zone&apos;s lighting and CCTV. Crowd figures
              combine field reports, planned events and a typical-day profile for each kind of area.
            </Text>
          </VStack>
        </>
      )}
    </Page>
  )
}
