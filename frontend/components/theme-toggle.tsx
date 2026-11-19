"use client"

import * as React from "react"
import { useTheme } from "next-themes"
import { Check, Monitor, Moon, Sun } from "lucide-react"
import { DropdownMenu } from "@astryxdesign/core/DropdownMenu"
import { Icon } from "@astryxdesign/core/Icon"

const MODES = [
  { value: "system", label: "Match device", icon: Monitor },
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
] as const

/** Appearance menu: follow the device, or force light or dark. */
export function ThemeToggle() {
  const { theme, resolvedTheme, setTheme } = useTheme()
  const [mounted, setMounted] = React.useState(false)
  React.useEffect(() => setMounted(true), [])
  const current = mounted ? theme ?? "system" : "system"
  const TriggerIcon = mounted && resolvedTheme === "dark" ? Moon : Sun

  return (
    <DropdownMenu
      hasChevron={false}
      alignment="end"
      button={{
        label: "Appearance",
        variant: "ghost",
        isIconOnly: true,
        tooltip: "Appearance",
        icon: <Icon icon={TriggerIcon} size="sm" />,
      }}
      items={[
        {
          type: "section",
          title: "Appearance",
          items: MODES.map((m) => ({
            id: m.value,
            label: m.label,
            icon: m.icon,
            endContent: current === m.value ? <Icon icon={Check} size="xsm" color="accent" aria-label="Selected" /> : undefined,
            onClick: () => setTheme(m.value),
          })),
        },
      ]}
    />
  )
}
