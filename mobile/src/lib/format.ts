function toDate(value: string | Date | null | undefined): Date | null {
  if (!value) return null
  const d = value instanceof Date ? value : new Date(value)
  return Number.isNaN(d.getTime()) ? null : d
}

/** "just now", "5 min ago", "3 h ago", "2 d ago" */
export function timeAgo(value: string | Date | null | undefined): string {
  const d = toDate(value)
  if (!d) return "—"
  const secs = Math.round((Date.now() - d.getTime()) / 1000)
  const abs = Math.abs(secs)
  if (abs < 45) return "just now"
  const [n, unit] = abs < 3600 ? [Math.round(abs / 60), "min"] : abs < 86400 ? [Math.round(abs / 3600), "h"] : [Math.round(abs / 86400), "d"]
  return secs >= 0 ? `${n} ${unit} ago` : `in ${n} ${unit}`
}

export function formatDate(value: string | Date | null | undefined): string {
  const d = toDate(value)
  return d ? d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "—"
}

export function formatTime(value: string | Date | null | undefined): string {
  const d = toDate(value)
  return d ? d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" }) : "—"
}

export function percent(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "—"
  return `${Math.round(value * 100)}%`
}

export function titleCase(value: string | null | undefined): string {
  if (!value) return ""
  return value.replace(/_/g, " ").toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase())
}

export function nowDateTime() {
  const now = new Date()
  const pad = (n: number) => String(n).padStart(2, "0")
  return {
    date: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`,
    time: `${pad(now.getHours())}:${pad(now.getMinutes())}`,
  }
}
