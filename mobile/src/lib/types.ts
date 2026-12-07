// Shapes returned by the JanRakshAI FastAPI backend (same as the web app).

export type UserRole = "ADMIN" | "OFFICER"

export interface SessionUser {
  id: string
  email: string
  name?: string | null
  rank?: string | null
  badge?: string | null
  role: UserRole
  status: string
}

export interface LoginResponse {
  token: string
  tokenType: string
  expiresIn: number
  user: SessionUser
}

export interface Zone {
  id: string
  zoneId: string
  name: string
  coords: [number, number][]
  type: string
}

export interface Stop {
  name?: string
  detail?: string
  lat?: number
  lng?: number
}

export interface Patrol {
  id: string
  patrolNumber: string
  status: "SCHEDULED" | "ACTIVE" | "PAUSED" | "COMPLETED" | "CANCELLED" | string
  currentLat?: number
  currentLng?: number
  lastLocationUpdate?: string
  startTime?: string
  endTime?: string
  scheduledStart?: string
  scheduledEnd?: string
  routeData?: { reasons?: string[] } | null
  checkpoints?: Stop[]
  completedCheckpoints: number
  totalCheckpoints: number
  zoneId?: string
  zone?: Zone
  distanceCovered?: number
  incidentsReported: number
  createdAt: string
}

export interface Alert {
  id: string
  type: string
  message: string
  priority: "CRITICAL" | "HIGH" | "MEDIUM" | "LOW" | string
  acknowledged: boolean
  zone?: { name: string } | null
  createdAt: string
}

export interface Driver {
  key?: string
  label: string
  detail: string
  effect: "up" | "down"
}

export interface LikelyCrime {
  crime: string
  category: string
  share: number
}

export interface TimelineHour {
  hour: number
  time: string
  risk_level: string
  combined_risk: number
  predicted_category: string
  drivers: Driver[]
  likely_crimes: LikelyCrime[]
  basis: string
}

export interface AssistantReply {
  reply: string
  lang: string
  intent: string
  source: "rules" | "llm"
  suggestions: { intent: string; label: string }[]
}
