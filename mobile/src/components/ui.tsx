import React from "react"
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from "react-native"
import { Ionicons } from "@expo/vector-icons"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { levelColor, useTheme } from "@/lib/theme"
import type { Driver } from "@/lib/types"

type IconName = React.ComponentProps<typeof Ionicons>["name"]

export function Screen({
  children,
  refreshing,
  onRefresh,
  header = true,
}: {
  children: React.ReactNode
  refreshing?: boolean
  onRefresh?: () => void
  header?: boolean
}) {
  const t = useTheme()
  const insets = useSafeAreaInsets()
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: t.bg }}
      contentContainerStyle={{ padding: 16, gap: 14, paddingTop: header ? 16 : insets.top + 16, paddingBottom: 32 }}
      keyboardShouldPersistTaps="handled"
      refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={t.subtle} /> : undefined}
    >
      {children}
    </ScrollView>
  )
}

export function Card({ children, style, muted }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; muted?: boolean }) {
  const t = useTheme()
  return (
    <View style={[styles.card, { backgroundColor: muted ? t.muted : t.card, borderColor: muted ? t.muted : t.border }, style]}>
      {children}
    </View>
  )
}

export function H1({ children }: { children: React.ReactNode }) {
  const t = useTheme()
  return <Text style={[styles.h1, { color: t.text }]}>{children}</Text>
}

export function H2({ children }: { children: React.ReactNode }) {
  const t = useTheme()
  return <Text style={[styles.h2, { color: t.text }]}>{children}</Text>
}

export function Body({ children, subtle, bold, style }: { children: React.ReactNode; subtle?: boolean; bold?: boolean; style?: StyleProp<any> }) {
  const t = useTheme()
  return <Text style={[{ color: subtle ? t.subtle : t.text, fontSize: subtle ? 14 : 15, lineHeight: subtle ? 20 : 22, fontWeight: bold ? "600" : "400" }, style]}>{children}</Text>
}

export function Row({ children, gap = 8, wrap, style }: { children: React.ReactNode; gap?: number; wrap?: boolean; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ flexDirection: "row", alignItems: "center", gap, flexWrap: wrap ? "wrap" : "nowrap" }, style]}>{children}</View>
}

type Variant = "primary" | "secondary" | "danger"

export function Button({
  label,
  onPress,
  variant = "secondary",
  icon,
  loading,
  disabled,
  big,
  style,
}: {
  label: string
  onPress: () => void
  variant?: Variant
  icon?: IconName
  loading?: boolean
  disabled?: boolean
  big?: boolean
  style?: StyleProp<ViewStyle>
}) {
  const t = useTheme()
  const bg = variant === "primary" ? t.accent : variant === "danger" ? t.danger : t.muted
  const fg = variant === "primary" ? t.accentText : variant === "danger" ? "#FFFFFF" : t.text
  const off = disabled || loading
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      onPress={onPress}
      disabled={off}
      style={({ pressed }) => [
        styles.button,
        big && styles.buttonBig,
        { backgroundColor: bg, opacity: off ? 0.55 : pressed ? 0.8 : 1 },
        style,
      ]}
    >
      {loading ? <ActivityIndicator color={fg} size="small" /> : icon ? <Ionicons name={icon} size={big ? 22 : 17} color={fg} /> : null}
      <Text style={{ color: fg, fontWeight: "600", fontSize: big ? 17 : 15 }}>{label}</Text>
    </Pressable>
  )
}

export function Badge({ label, color }: { label: string; color: string }) {
  return (
    <View style={[styles.badge, { backgroundColor: color + "22", borderColor: color + "55" }]}>
      <Text style={{ color, fontSize: 12, fontWeight: "700" }}>{label}</Text>
    </View>
  )
}

export function LevelBadge({ level, suffix }: { level: string; suffix?: string }) {
  const t = useTheme()
  return <Badge label={`${level.replace(/_/g, " ")}${suffix ? ` · ${suffix}` : ""}`} color={levelColor(level, t)} />
}

export function Field({ label, optional, ...props }: TextInputProps & { label: string; optional?: boolean }) {
  const t = useTheme()
  return (
    <View style={{ gap: 6, flex: props.style ? undefined : undefined }}>
      <Text style={{ color: t.text, fontWeight: "600", fontSize: 14 }}>
        {label}
        {optional ? <Text style={{ color: t.subtle, fontWeight: "400" }}> (optional)</Text> : null}
      </Text>
      <TextInput
        placeholderTextColor={t.subtle}
        {...props}
        style={[
          styles.input,
          { color: t.text, backgroundColor: t.card, borderColor: t.border },
          props.multiline && { minHeight: 100, textAlignVertical: "top", paddingTop: 12 },
          props.style,
        ]}
      />
    </View>
  )
}

export function Chip({ label, selected, onPress }: { label: string; selected?: boolean; onPress: () => void }) {
  const t = useTheme()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      onPress={onPress}
      style={[styles.chip, { backgroundColor: selected ? t.accent : t.card, borderColor: selected ? t.accent : t.border }]}
    >
      <Text style={{ color: selected ? t.accentText : t.text, fontWeight: "600", fontSize: 14 }}>{label}</Text>
    </Pressable>
  )
}

export function Progress({ value, color }: { value: number; color?: string }) {
  const t = useTheme()
  return (
    <View style={[styles.track, { backgroundColor: t.muted }]}>
      <View style={{ width: `${Math.max(0, Math.min(100, value))}%`, height: "100%", borderRadius: 4, backgroundColor: color ?? t.accent }} />
    </View>
  )
}

export function EmptyState({ icon, title, description, action }: { icon: IconName; title: string; description?: string; action?: React.ReactNode }) {
  const t = useTheme()
  return (
    <View style={{ alignItems: "center", paddingVertical: 28, gap: 8 }}>
      <Ionicons name={icon} size={36} color={t.subtle} />
      <Body bold style={{ textAlign: "center" }}>{title}</Body>
      {description ? <Body subtle style={{ textAlign: "center", maxWidth: 320 }}>{description}</Body> : null}
      {action}
    </View>
  )
}

export function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <Card>
      <EmptyState icon="cloud-offline-outline" title="Could not load" description={message} action={<Button label="Try again" icon="refresh" onPress={onRetry} />} />
    </Card>
  )
}

export function Loading() {
  const t = useTheme()
  return (
    <View style={{ paddingVertical: 40 }}>
      <ActivityIndicator color={t.subtle} />
    </View>
  )
}

export function Banner({ text, tone = "info" }: { text: string; tone?: "info" | "error" | "success" }) {
  const t = useTheme()
  const color = tone === "error" ? t.danger : tone === "success" ? t.success : t.accent
  return (
    <View style={[styles.banner, { backgroundColor: color + "18", borderColor: color + "55" }]}>
      <Ionicons name={tone === "error" ? "alert-circle" : tone === "success" ? "checkmark-circle" : "information-circle"} size={18} color={color} />
      <Text style={{ color: t.text, flex: 1, fontSize: 14, lineHeight: 20 }}>{text}</Text>
    </View>
  )
}

/** Why the model rates the risk this way: each factor and its direction. */
export function DriverList({ drivers, max = 3 }: { drivers: Driver[] | undefined; max?: number }) {
  const t = useTheme()
  if (!drivers?.length) return null
  return (
    <View style={{ gap: 8 }}>
      {drivers.slice(0, max).map((d, i) => (
        <Row key={d.key ?? i} gap={8} style={{ alignItems: "flex-start" }}>
          <Ionicons name={d.effect === "up" ? "arrow-up-circle" : "arrow-down-circle"} size={18} color={d.effect === "up" ? t.danger : t.success} style={{ marginTop: 1 }} />
          <View style={{ flex: 1 }}>
            <Body bold>{d.label}</Body>
            <Body subtle>{d.detail}</Body>
          </View>
        </Row>
      ))}
    </View>
  )
}

/** 24 bars, one per hour, coloured by risk level; the current hour is outlined. */
export function RiskBars({ points, currentHour }: { points: { hour: number; value: number; level: string }[]; currentHour: number }) {
  const t = useTheme()
  const max = Math.max(0.01, ...points.map((p) => p.value))
  return (
    <View accessible accessibilityLabel="Risk by hour in your zone today">
      <View style={{ flexDirection: "row", alignItems: "flex-end", height: 72, gap: 2 }}>
        {Array.from({ length: 24 }, (_, h) => {
          const p = points.find((x) => x.hour === h)
          const height = p ? Math.max(4, (p.value / max) * 72) : 4
          return (
            <View
              key={h}
              style={{
                flex: 1,
                height,
                borderRadius: 2,
                backgroundColor: p ? levelColor(p.level, t) : t.muted,
                opacity: h < currentHour ? 0.45 : 1,
                borderWidth: h === currentHour ? 2 : 0,
                borderColor: t.text,
              }}
            />
          )
        })}
      </View>
      <Row style={{ justifyContent: "space-between", marginTop: 4 }}>
        {["00", "06", "12", "18", "23"].map((l) => (
          <Text key={l} style={{ color: t.subtle, fontSize: 11 }}>{l}:00</Text>
        ))}
      </Row>
    </View>
  )
}

const styles = StyleSheet.create({
  card: { borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, padding: 16, gap: 12 },
  h1: { fontSize: 26, fontWeight: "700", letterSpacing: -0.3 },
  h2: { fontSize: 18, fontWeight: "700" },
  button: { minHeight: 44, paddingHorizontal: 16, borderRadius: 10, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  buttonBig: { minHeight: 58, borderRadius: 14 },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, borderWidth: 1, alignSelf: "flex-start" },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, minHeight: 46, fontSize: 16 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  track: { height: 8, borderRadius: 4, overflow: "hidden" },
  banner: { flexDirection: "row", gap: 8, borderWidth: 1, borderRadius: 10, padding: 12, alignItems: "flex-start" },
})
