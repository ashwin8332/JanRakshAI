import { formatDistanceToNowStrict } from "date-fns"

function toDate(value: string | Date | null | undefined): Date | null {
  if (!value) return null
  const d = value instanceof Date ? value : new Date(value)
  return Number.isNaN(d.getTime()) ? null : d
}

/** "5 min ago", "in 2 hours", or "—" for missing/invalid dates */
export function timeAgo(value: string | Date | null | undefined): string {
  const d = toDate(value)
  if (!d) return "—"
  if (Math.abs(Date.now() - d.getTime()) < 45_000) return "just now"
  return formatDistanceToNowStrict(d, { addSuffix: true })
}

export function formatDateTime(value: string | Date | null | undefined): string {
  const d = toDate(value)
  if (!d) return "—"
  return d.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })
}

export function formatDate(value: string | Date | null | undefined): string {
  const d = toDate(value)
  if (!d) return "—"
  return d.toLocaleDateString(undefined, { dateStyle: "medium" })
}

export function formatTime(value: string | Date | null | undefined): string {
  const d = toDate(value)
  if (!d) return "—"
  return d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })
}

export function percent(value: number | null | undefined, digits = 0): string {
  if (value == null || !Number.isFinite(value)) return "—"
  return `${(value * 100).toFixed(digits)}%`
}

export function titleCase(value: string | null | undefined): string {
  if (!value) return ""
  return value.replace(/_/g, " ").toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase())
}
