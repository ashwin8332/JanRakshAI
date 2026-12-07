import type { Alert, AssistantReply, LoginResponse, Patrol, SessionUser, TimelineHour } from "./types"

const REQUEST_TIMEOUT_MS = 30_000

/**
 * Backend URL from .env (EXPO_PUBLIC_API_URL); can be changed on the login screen.
 * "/" means the same website (used by the Vercel web build, which proxies /api).
 */
export const DEFAULT_API_URL = (process.env.EXPO_PUBLIC_API_URL || "http://localhost:8000").replace(/\/+$/, "")

let baseUrl = DEFAULT_API_URL
let token: string | null = null
let onUnauthorized: (() => void) | null = null

export function configureApi(opts: { baseUrl?: string; token?: string | null; onUnauthorized?: () => void }) {
  if (opts.baseUrl !== undefined) baseUrl = opts.baseUrl.replace(/\/+$/, "")
  if (opts.token !== undefined) token = opts.token
  if (opts.onUnauthorized !== undefined) onUnauthorized = opts.onUnauthorized
}

export function getApiUrl() {
  return baseUrl
}

export class APIError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.name = "APIError"
    this.status = status
  }
}

export function errorMessage(err: unknown, fallback = "Something went wrong. Please try again.") {
  if (err instanceof Error && err.message) return err.message
  return fallback
}

async function request<T = any>(endpoint: string, init: RequestInit & { auth?: boolean } = {}): Promise<T> {
  const { auth = true, ...rest } = init
  const headers: Record<string, string> = { "Content-Type": "application/json", Accept: "application/json" }
  if (auth && token) headers.Authorization = `Bearer ${token}`

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
  let res: Response
  try {
    res = await fetch(`${baseUrl}${endpoint}`, { ...rest, headers, signal: controller.signal })
  } catch (err) {
    if ((err as Error)?.name === "AbortError") throw new APIError("The server took too long to respond. Please try again.", 0)
    throw new APIError(`Unable to reach the JanRakshAI server${baseUrl ? ` at ${baseUrl}` : ""}. Check the server address and your connection.`, 0)
  } finally {
    clearTimeout(timer)
  }

  if (!res.ok) {
    let message = `Request failed (${res.status})`
    try {
      const body = await res.json()
      if (typeof body?.detail === "string") message = body.detail
      else if (Array.isArray(body?.detail) && body.detail[0]?.msg) message = body.detail[0].msg
    } catch {
      if (res.status >= 500) message = "The server ran into a problem. Please try again shortly."
    }
    if (res.status === 401 && auth && token) onUnauthorized?.()
    if (res.status === 429) message = "Too many attempts. Please wait a few minutes and try again."
    throw new APIError(message, res.status)
  }
  if (res.status === 204) return null as T
  return res.json()
}

const post = <T = any>(endpoint: string, body?: unknown, auth = true) =>
  request<T>(endpoint, { method: "POST", body: body === undefined ? undefined : JSON.stringify(body), auth })

export const authAPI = {
  login: (email: string, password: string) => post<LoginResponse>("/api/auth/login", { email, password }, false),
  me: () => request<SessionUser>("/api/auth/me"),
  demo: () =>
    request<{ enabled: boolean; password?: string; accounts?: { admin: string; officer: string } }>("/api/auth/demo", { auth: false }),
}

export const patrolsAPI = {
  getMine: () => request<Patrol[]>("/api/patrols/mine"),
  updateLocation: (id: string, latitude: number, longitude: number) => post(`/api/patrols/${id}/location`, { latitude, longitude }),
  completeCheckpoint: (id: string) => post(`/api/patrols/${id}/checkpoint`),
  start: (id: string) => post(`/api/patrols/${id}/start`),
  end: (id: string) => post(`/api/patrols/${id}/end`),
}

export const alertsAPI = {
  getAll: (limit = 100) => request<Alert[]>(`/api/alerts?limit=${limit}`),
  getUnacknowledged: () => request<Alert[]>("/api/alerts/unacknowledged"),
  acknowledge: (id: string) => post<Alert>(`/api/alerts/${id}/acknowledge`),
  createEmergency: (message: string, patrolId?: string, zoneId?: string) => {
    const params = new URLSearchParams({ message })
    if (patrolId) params.append("patrol_id", patrolId)
    if (zoneId) params.append("zone_id", zoneId)
    return post(`/api/alerts/emergency?${params.toString()}`)
  },
}

export interface NewFIR {
  incidentType: string
  incidentDate: string
  incidentTime: string
  location: string
  latitude?: number
  longitude?: number
  description: string
  complainantName: string
  accusedDescription?: string
  evidence?: { name: string; image: string }[]
  patrolId?: string
  zoneId?: string
}

export const firsAPI = {
  create: (data: NewFIR) => post<{ id: string; firNumber: string }>("/api/firs", data),
}

export const predictionsAPI = {
  getZoneTimeline: (zoneId: string) => request<{ timeline: TimelineHour[] }>(`/api/predictions/zone/${zoneId}/timeline`),
}

export const assistantAPI = {
  chat: (data: { message?: string; lang?: string; intent?: string }) => post<AssistantReply>("/api/assistant/chat", data),
}

/** The officer's current patrol (active or paused), if any. */
export function currentPatrol(list: Patrol[]): Patrol | null {
  return list.find((p) => p.status === "ACTIVE" || p.status === "PAUSED") ?? null
}
