import { useMemo } from "react"
import { View } from "react-native"
import { Ionicons } from "@expo/vector-icons"
import { Badge, Body, Card, EmptyState, ErrorState, Loading, Row, Screen } from "@/components/ui"
import { patrolsAPI } from "@/lib/api"
import { formatDate, formatTime, titleCase } from "@/lib/format"
import { useApi } from "@/lib/hooks"
import { useTheme } from "@/lib/theme"
import type { Patrol } from "@/lib/types"

function duration(p: Patrol) {
  if (!p.startTime || !p.endTime) return null
  const mins = Math.max(0, Math.round((new Date(p.endTime).getTime() - new Date(p.startTime).getTime()) / 60000))
  return mins >= 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : `${mins}m`
}

function Stat({ label, value, icon }: { label: string; value: number; icon: React.ComponentProps<typeof Ionicons>["name"] }) {
  const t = useTheme()
  return (
    <Card style={{ flex: 1, minWidth: 140, gap: 4 }}>
      <Ionicons name={icon} size={20} color={t.accent} />
      <Body bold style={{ fontSize: 24, lineHeight: 30 }}>{value}</Body>
      <Body subtle>{label}</Body>
    </Card>
  )
}

export default function History() {
  const t = useTheme()
  const { data, error, loading, reload } = useApi(() => patrolsAPI.getMine())
  const stats = useMemo(() => {
    const list = data ?? []
    return {
      total: list.length,
      completed: list.filter((p) => p.status === "COMPLETED").length,
      stops: list.reduce((s, p) => s + (p.completedCheckpoints || 0), 0),
      incidents: list.reduce((s, p) => s + (p.incidentsReported || 0), 0),
    }
  }, [data])

  return (
    <Screen refreshing={loading && !!data} onRefresh={reload}>
      {error && !data ? (
        <ErrorState message={error} onRetry={reload} />
      ) : !data ? (
        <Loading />
      ) : (
        <>
          <Row gap={10} wrap>
            <Stat label="Patrols" value={stats.total} icon="git-branch-outline" />
            <Stat label="Completed" value={stats.completed} icon="checkmark-done-outline" />
            <Stat label="Stops visited" value={stats.stops} icon="location-outline" />
            <Stat label="Incidents" value={stats.incidents} icon="warning-outline" />
          </Row>
          {data.length === 0 ? (
            <Card>
              <EmptyState icon="time-outline" title="No patrols yet" description="Patrols the command center assigns to you appear here." />
            </Card>
          ) : (
            data.map((p) => {
              const d = duration(p)
              return (
                <Card key={p.id}>
                  <Row style={{ justifyContent: "space-between" }}>
                    <Body bold>{p.patrolNumber}</Body>
                    <Badge label={titleCase(p.status)} color={p.status === "COMPLETED" ? t.success : p.status === "ACTIVE" ? t.accent : t.subtle} />
                  </Row>
                  <View style={{ gap: 2 }}>
                    <Body subtle>
                      {p.zone?.name ?? "No zone"} · {formatDate(p.startTime ?? p.scheduledStart ?? p.createdAt)}
                      {p.startTime ? ` · ${formatTime(p.startTime)}` : ""}
                      {d ? ` · ${d}` : ""}
                    </Body>
                    <Body subtle>
                      {p.completedCheckpoints} of {p.totalCheckpoints} stops · {p.incidentsReported} incident{p.incidentsReported === 1 ? "" : "s"}
                    </Body>
                  </View>
                </Card>
              )
            })
          )}
        </>
      )}
    </Screen>
  )
}
