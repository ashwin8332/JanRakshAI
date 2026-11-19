"use client"

import React, { useEffect, useState } from "react"
import { useTheme } from "next-themes"
import { CheckCircle2, Download, KeyRound, Monitor, Moon, Server, Sun, User } from "lucide-react"
import { VStack, HStack } from "@astryxdesign/core/Stack"
import { Grid } from "@astryxdesign/core/Grid"
import { Card } from "@astryxdesign/core/Card"
import { Text } from "@astryxdesign/core/Text"
import { Button } from "@astryxdesign/core/Button"
import { Icon } from "@astryxdesign/core/Icon"
import { TextInput } from "@astryxdesign/core/TextInput"
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl"
import { MetadataList, MetadataListItem } from "@astryxdesign/core/MetadataList"
import { List, ListItem } from "@astryxdesign/core/List"
import { StatusDot } from "@astryxdesign/core/StatusDot"
import { Banner } from "@astryxdesign/core/Banner"
import { Token } from "@astryxdesign/core/Token"
import { Page, PageSection } from "@/components/page-states"
import { authAPI, errorMessage, predictionsAPI } from "@/lib/api"
import { saveSession, useSession } from "@/lib/auth"
import { timeAgo } from "@/lib/format"
import { toast } from "@/lib/notify"
import { useApi } from "@/lib/use-api"
import { usePWAInstall } from "@/lib/use-pwa-install"

interface Health {
  status: string
  version: string
  database: string
  databaseReachable: boolean
  persistentStorage: boolean
}

async function loadStatus() {
  const [health, model] = await Promise.all([fetch("/api/health").then(async (r) => (await r.json()) as Health), predictionsAPI.getStats()])
  return { health, model }
}

export default function AdminSettings() {
  const session = useSession()
  const { theme, setTheme } = useTheme()
  const [mounted, setMounted] = useState(false)
  const { canPrompt, installed, install } = usePWAInstall()
  const [pw, setPw] = useState({ current: "", next: "", confirm: "" })
  const [tried, setTried] = useState(false)
  const [saving, setSaving] = useState(false)
  const status = useApi(loadStatus, [])

  useEffect(() => setMounted(true), [])

  const user = session?.user
  const isDemo = user?.email.endsWith("@janrakshai.demo")
  const pwErrors = {
    current: !pw.current ? "Enter your current password." : "",
    next: pw.next.length < 8 ? "At least 8 characters." : "",
    confirm: pw.next !== pw.confirm ? "Passwords do not match." : "",
  }
  const err = (k: keyof typeof pwErrors) => (tried && pwErrors[k] ? { type: "error" as const, message: pwErrors[k] } : undefined)

  const changePassword = async () => {
    setTried(true)
    if (Object.values(pwErrors).some(Boolean)) return
    setSaving(true)
    try {
      saveSession(await authAPI.changePassword(pw.current, pw.next))
      setPw({ current: "", next: "", confirm: "" })
      setTried(false)
      toast.success("Password changed. Other devices have been signed out.")
    } catch (e) {
      toast.error(errorMessage(e))
    } finally {
      setSaving(false)
    }
  }

  const health = status.data?.health
  const model = status.data?.model
  const rows: { label: string; ok: boolean; value: string }[] = [
    { label: "API", ok: health?.status === "healthy", value: health ? `${health.status}, version ${health.version}` : "Checking" },
    { label: "Database", ok: !!health?.databaseReachable, value: health ? health.database : "Checking" },
    { label: "Prediction model", ok: !!model?.model_loaded, value: model ? `${model.model_type}, ${model.feature_count} features` : "Checking" },
  ]

  return (
    <Page title="Settings" description="Your account, appearance and system status." width="narrow">
      <Card>
        <PageSection title="Account" description={`Signed in as ${user?.email ?? ""}`}>
          <MetadataList columns={3}>
            <MetadataListItem label="Name" icon={<Icon icon={User} size="xsm" />}>{user?.name || "-"}</MetadataListItem>
            <MetadataListItem label="Rank and badge">{[user?.rank, user?.badge].filter(Boolean).join(" · ") || "-"}</MetadataListItem>
            <MetadataListItem label="Role">
              <Token label={user?.role === "ADMIN" ? "Administrator" : "Officer"} size="sm" color={user?.role === "ADMIN" ? "blue" : "default"} />
            </MetadataListItem>
          </MetadataList>
        </PageSection>
      </Card>

      <Card>
        <PageSection title="Change password" description="Changing your password signs you out on all other devices.">
          {isDemo ? (
            <Text type="supporting">Demo account passwords cannot be changed.</Text>
          ) : (
            <VStack gap={4}>
              <Grid columns={{ minWidth: 200, repeat: "fit" }} gap={4}>
                <TextInput label="Current password" type="password" autoComplete="current-password" value={pw.current} onChange={(v) => setPw({ ...pw, current: v })} status={err("current")} />
                <TextInput label="New password" type="password" autoComplete="new-password" value={pw.next} onChange={(v) => setPw({ ...pw, next: v })} status={err("next")} />
                <TextInput label="Confirm new password" type="password" autoComplete="new-password" value={pw.confirm} onChange={(v) => setPw({ ...pw, confirm: v })} status={err("confirm")} />
              </Grid>
              <HStack>
                <Button label="Update password" variant="primary" icon={<Icon icon={KeyRound} size="sm" />} isLoading={saving} onClick={changePassword} />
              </HStack>
            </VStack>
          )}
        </PageSection>
      </Card>

      <Card>
        <PageSection title="Appearance" description="Follow your device, or always use light or dark.">
          <SegmentedControl label="Appearance" value={mounted ? theme ?? "system" : "system"} onChange={setTheme} layout="fill">
            <SegmentedControlItem value="system" label="Match device" icon={<Icon icon={Monitor} size="xsm" />} />
            <SegmentedControlItem value="light" label="Light" icon={<Icon icon={Sun} size="xsm" />} />
            <SegmentedControlItem value="dark" label="Dark" icon={<Icon icon={Moon} size="xsm" />} />
          </SegmentedControl>
        </PageSection>
      </Card>

      <Card>
        <PageSection title="Install app" description="Use JanRakshAI like a native app on phones, tablets and desktops.">
          {installed ? (
            <HStack gap={2} vAlign="center"><Icon icon={CheckCircle2} size="sm" color="success" /><Text type="body">Installed on this device</Text></HStack>
          ) : canPrompt ? (
            <HStack><Button label="Install JanRakshAI" variant="primary" icon={<Icon icon={Download} size="sm" />} onClick={() => install()} /></HStack>
          ) : (
            <List listStyle="disc" density="compact" edge="flush">
              <ListItem label="Android, Chrome or Edge" description="Open the browser menu, then choose Install app or Add to Home screen." />
              <ListItem label="iPhone or iPad (Safari)" description="Tap Share, then Add to Home Screen." />
              <ListItem label="Desktop Chrome or Edge" description="Use the install icon in the address bar." />
            </List>
          )}
        </PageSection>
      </Card>

      <Card>
        <PageSection
          title="System status"
          description={status.updatedAt ? `Checked ${timeAgo(status.updatedAt)}` : "Checking"}
          actions={<Button label="Recheck" variant="secondary" size="sm" icon={<Icon icon={Server} size="sm" />} isLoading={status.loading} onClick={status.reload} />}
        >
          {status.error && !status.data ? (
            <Banner status="error" title={status.error} collapsible={false} />
          ) : (
            <VStack gap={3}>
              <List hasDividers edge="flush">
                {rows.map((r) => (
                  <ListItem
                    key={r.label}
                    label={r.label}
                    endContent={<HStack gap={2} vAlign="center"><Text type="body">{r.value}</Text><StatusDot variant={r.ok ? "success" : "warning"} label={r.ok ? "OK" : "Check"} /></HStack>}
                  />
                ))}
              </List>
              {health && !health.persistentStorage && (
                <Banner
                  status="warning"
                  title="Demo storage"
                  description="Data is kept in temporary server storage and can reset when the server restarts. Connect a PostgreSQL database (DATABASE_URL) to keep it permanently."
                  collapsible={false}
                />
              )}
            </VStack>
          )}
        </PageSection>
      </Card>
    </Page>
  )
}
