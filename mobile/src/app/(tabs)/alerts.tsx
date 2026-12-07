import { useMemo, useState } from "react"
import { View } from "react-native"
import { Badge, Body, Button, Card, Chip, EmptyState, ErrorState, Loading, Row, Screen } from "@/components/ui"
import { alertsAPI, errorMessage } from "@/lib/api"
import { timeAgo, titleCase } from "@/lib/format"
import { useApi } from "@/lib/hooks"
import { notify } from "@/lib/notify"
import { levelColor, useTheme } from "@/lib/theme"
import type { Alert } from "@/lib/types"

type Filter = "open" | "emergency" | "all"

export default function Alerts() {
  const t = useTheme()
  const [filter, setFilter] = useState<Filter>("open")
  const [busy, setBusy] = useState<string | null>(null)
  const { data, error, loading, reload, setData } = useApi(() => alertsAPI.getAll(100), { pollMs: 30_000 })

  const alerts = useMemo(() => {
    const all = data ?? []
    if (filter === "open") return all.filter((a) => !a.acknowledged)
    if (filter === "emergency") return all.filter((a) => a.type === "EMERGENCY")
    return all
  }, [data, filter])
  const openCount = (data ?? []).filter((a) => !a.acknowledged).length

  const acknowledge = async (a: Alert) => {
    setBusy(a.id)
    try {
      const updated = await alertsAPI.acknowledge(a.id)
      setData((list) => (list ?? []).map((x) => (x.id === a.id ? { ...x, ...updated, acknowledged: true } : x)))
    } catch (err) {
      notify("Could not acknowledge", errorMessage(err))
    } finally {
      setBusy(null)
    }
  }

  return (
    <Screen refreshing={loading && !!data} onRefresh={reload}>
      <Body subtle>{openCount} open. Refreshes every 30 seconds; pull down to refresh now.</Body>
      <Row gap={8} wrap>
        <Chip label="Open" selected={filter === "open"} onPress={() => setFilter("open")} />
        <Chip label="Emergency" selected={filter === "emergency"} onPress={() => setFilter("emergency")} />
        <Chip label="All" selected={filter === "all"} onPress={() => setFilter("all")} />
      </Row>
      {error && !data ? (
        <ErrorState message={error} onRetry={reload} />
      ) : !data ? (
        <Loading />
      ) : alerts.length === 0 ? (
        <Card>
          <EmptyState icon="notifications-off-outline" title={filter === "open" ? "No open alerts" : "No alerts"} description="New alerts from the command center appear here." />
        </Card>
      ) : (
        alerts.map((a) => (
          <Card key={a.id} style={a.type === "EMERGENCY" ? { borderColor: t.danger, borderWidth: 1 } : undefined}>
            <Body>{a.message}</Body>
            <Row wrap>
              <Badge label={titleCase(a.priority)} color={levelColor(a.priority, t)} />
              <View style={{ flexShrink: 1 }}>
                <Body subtle>
                  {titleCase(a.type)}
                  {a.zone?.name ? ` · ${a.zone.name}` : ""} · {timeAgo(a.createdAt)}
                  {a.acknowledged ? " · acknowledged" : ""}
                </Body>
              </View>
            </Row>
            {!a.acknowledged ? <Button label="Acknowledge" icon="checkmark" loading={busy === a.id} disabled={!!busy} onPress={() => acknowledge(a)} /> : null}
          </Card>
        ))
      )}
    </Screen>
  )
}
