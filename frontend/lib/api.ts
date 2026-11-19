import { clearSession, getToken, type SessionUser } from "@/lib/auth"

// Same-origin by default: Next.js proxies /api/* to the backend (see next.config.mjs).
// Set NEXT_PUBLIC_API_URL only if the browser should call the backend directly.
const API_BASE = (process.env.NEXT_PUBLIC_API_URL || "").replace(/\/+$/, "");
const REQUEST_TIMEOUT_MS = 30_000;

export class APIError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "APIError";
    this.status = status;
  }
}

/** Human readable message for any thrown value (for toasts / inline errors). */
export function errorMessage(err: unknown, fallback = "Something went wrong. Please try again.") {
  if (err instanceof APIError) return err.message;
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

function redirectToLogin() {
  if (typeof window === "undefined") return;
  const path = window.location.pathname + window.location.search;
  if (window.location.pathname.startsWith("/login")) return;
  window.location.href = `/login?next=${encodeURIComponent(path)}&expired=1`;
}

async function fetchAPI(endpoint: string, options: RequestInit & { auth?: boolean } = {}) {
  const { auth = true, ...init } = options;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(init.headers as Record<string, string> | undefined),
  };
  const token = auth ? getToken() : null;
  if (token) headers.Authorization = `Bearer ${token}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${endpoint}`, { ...init, headers, signal: init.signal ?? controller.signal });
  } catch (err) {
    if ((err as Error)?.name === "AbortError") {
      throw new APIError("The server took too long to respond. Please try again.", 0);
    }
    throw new APIError("Unable to reach the JanRakshAI API. Check your connection and try again.", 0);
  } finally {
    clearTimeout(timer);
  }

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      if (typeof body?.detail === "string") message = body.detail;
      else if (Array.isArray(body?.detail) && body.detail[0]?.msg) message = body.detail[0].msg;
    } catch {
      if (res.status >= 500) message = "The server ran into a problem. Please try again shortly.";
      if (res.status === 404) message = "The API could not be found. Is BACKEND_URL configured?";
    }
    if (res.status === 401 && auth && token) {
      clearSession();
      redirectToLogin();
    }
    if (res.status === 429) message = "Too many attempts. Please wait a few minutes and try again.";
    throw new APIError(message, res.status);
  }

  if (res.status === 204) return null;
  return res.json();
}

// Auth
export interface LoginResponse {
  token: string;
  tokenType: string;
  expiresIn: number;
  user: SessionUser;
}

export const authAPI = {
  login: (email: string, password: string): Promise<LoginResponse> =>
    fetchAPI("/api/auth/login", { method: "POST", body: JSON.stringify({ email, password }), auth: false }),
  me: (): Promise<SessionUser> => fetchAPI("/api/auth/me"),
  demo: (): Promise<{ enabled: boolean; password?: string; accounts?: { admin: string; officer: string } }> =>
    fetchAPI("/api/auth/demo", { auth: false }),
  changePassword: (currentPassword: string, newPassword: string): Promise<LoginResponse> =>
    fetchAPI("/api/auth/change-password", { method: "POST", body: JSON.stringify({ currentPassword, newPassword }) }),
};

// Zones
export const zonesAPI = {
  getAll: () => fetchAPI("/api/zones"),
  getById: (id: string) => fetchAPI(`/api/zones/${id}`),
  seed: () => fetchAPI("/api/zones/seed", { method: "POST" }),
  updateRiskScore: (id: string, score: number) => 
    fetchAPI(`/api/zones/${id}/risk-score?risk_score=${score}`, { method: "PATCH" }),
};

// Patrols
export const patrolsAPI = {
  getAll: (status?: string) => fetchAPI(`/api/patrols${status ? `?status=${encodeURIComponent(status)}` : ""}`),
  getActive: () => fetchAPI("/api/patrols/active"),
  getMine: () => fetchAPI("/api/patrols/mine"),
  getById: (id: string) => fetchAPI(`/api/patrols/${id}`),
  create: (data: any) => fetchAPI("/api/patrols", { method: "POST", body: JSON.stringify(data) }),
  update: (id: string, data: any) => fetchAPI(`/api/patrols/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  updateLocation: (id: string, lat: number, lng: number) => 
    fetchAPI(`/api/patrols/${id}/location`, { method: "POST", body: JSON.stringify({ latitude: lat, longitude: lng }) }),
  start: (id: string) => fetchAPI(`/api/patrols/${id}/start`, { method: "POST" }),
  end: (id: string) => fetchAPI(`/api/patrols/${id}/end`, { method: "POST" }),
  completeCheckpoint: (id: string) => fetchAPI(`/api/patrols/${id}/checkpoint`, { method: "POST" }),
};

// Complaints
export const complaintsAPI = {
  getAll: (filters?: { status?: string; priority?: string; type?: string }) => {
    const params = new URLSearchParams();
    if (filters?.status) params.append("status", filters.status);
    if (filters?.priority) params.append("priority", filters.priority);
    if (filters?.type) params.append("type", filters.type);
    return fetchAPI(`/api/complaints?${params.toString()}`);
  },
  getStats: () => fetchAPI("/api/complaints/stats"),
  getById: (id: string) => fetchAPI(`/api/complaints/${id}`),
  create: (data: any) => fetchAPI("/api/complaints", { method: "POST", body: JSON.stringify(data) }),
  update: (id: string, data: any) => fetchAPI(`/api/complaints/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  resolve: (id: string, resolution: string) => 
    fetchAPI(`/api/complaints/${id}/resolve?resolution=${encodeURIComponent(resolution)}`, { method: "POST" }),
  escalate: (id: string, officerId: string) => 
    fetchAPI(`/api/complaints/${id}/escalate?officer_id=${encodeURIComponent(officerId)}`, { method: "POST" }),
};

// FIRs
export const firsAPI = {
  getAll: (filters?: { status?: string; incidentType?: string }) => {
    const params = new URLSearchParams();
    if (filters?.status) params.append("status", filters.status);
    if (filters?.incidentType) params.append("incidentType", filters.incidentType);
    return fetchAPI(`/api/firs?${params.toString()}`);
  },
  getStats: () => fetchAPI("/api/firs/stats"),
  getRecent: (limit?: number) => fetchAPI(`/api/firs/recent${limit ? `?limit=${limit}` : ""}`),
  getById: (id: string) => fetchAPI(`/api/firs/${id}`),
  create: (data: any) => fetchAPI("/api/firs", { method: "POST", body: JSON.stringify(data) }),
  update: (id: string, data: any) => fetchAPI(`/api/firs/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  assign: (id: string, officerId: string) => 
    fetchAPI(`/api/firs/${id}/assign?officer_id=${encodeURIComponent(officerId)}`, { method: "POST" }),
};

// Alerts
export const alertsAPI = {
  getAll: (filters?: { acknowledged?: boolean; type?: string; limit?: number }) => {
    const params = new URLSearchParams();
    if (filters?.acknowledged !== undefined) params.append("acknowledged", String(filters.acknowledged));
    if (filters?.type) params.append("type", filters.type);
    if (filters?.limit) params.append("limit", String(filters.limit));
    return fetchAPI(`/api/alerts?${params.toString()}`);
  },
  getUnacknowledged: () => fetchAPI("/api/alerts/unacknowledged"),
  getCounts: () => fetchAPI("/api/alerts/count"),
  create: (data: any) => fetchAPI("/api/alerts", { method: "POST", body: JSON.stringify(data) }),
  acknowledge: (id: string) => fetchAPI(`/api/alerts/${id}/acknowledge`, { method: "POST" }),
  acknowledgeAll: () => fetchAPI("/api/alerts/acknowledge-all", { method: "POST" }),
  createEmergency: (message: string, patrolId?: string, zoneId?: string) => {
    const params = new URLSearchParams({ message });
    if (patrolId) params.append("patrol_id", patrolId);
    if (zoneId) params.append("zone_id", zoneId);
    return fetchAPI(`/api/alerts/emergency?${params.toString()}`, { method: "POST" });
  },
};

// Officers
export const officersAPI = {
  getAll: () => fetchAPI("/api/officers"),
  getById: (id: string) => fetchAPI(`/api/officers/${id}`),
  getAvailable: () => fetchAPI("/api/officers/available"),
  invite: (data: {
    email: string;
    name?: string;
    rank?: string;
    badge?: string;
    phone?: string;
    role?: "ADMIN" | "OFFICER";
    password?: string;
  }) => fetchAPI("/api/officers/invite", { method: "POST", body: JSON.stringify(data) }),
  update: (id: string, data: any) => 
    fetchAPI(`/api/officers/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  delete: (id: string) => fetchAPI(`/api/officers/${id}`, { method: "DELETE" }),
};

// Hotspots & Crime Data
export const hotspotsAPI = {
  getData: () => fetchAPI("/api/hotspots/data"),
  getAllCoordinates: () => fetchAPI("/api/hotspots/all-coordinates"),
  getCrimes: (limit = 3000) => fetchAPI(`/api/hotspots/crimes?limit=${limit}`),
  getCrimesSummary: () => fetchAPI("/api/hotspots/crimes/summary"),
  getStats: () => fetchAPI("/api/hotspots/stats"),
  getClusters: (zoneId: string, startHour?: number, hours = 4, limit = 5) =>
    fetchAPI(`/api/hotspots/zone/${zoneId}/clusters?hours=${hours}&limit=${limit}${startHour === undefined ? "" : `&start_hour=${startHour}`}`),
};

// AI Predictions & Patrol Generation
export const predictionsAPI = {
  // Get crime predictions and patrol recommendations for a specific date
  getDayPredictions: (date: string, numPatrols?: number) => 
    fetchAPI(`/api/predictions/day/${date}${numPatrols ? `?num_patrols=${numPatrols}` : ""}`),
  
  // Generate AI-based patrols and save to database
  generatePatrols: (date: string, numPatrols: number = 10, autoAssign: boolean = false) =>
    fetchAPI(`/api/predictions/generate-patrols?date_str=${date}&num_patrols=${numPatrols}&auto_assign_officers=${autoAssign}`, {
      method: "POST"
    }),
  
  // Get 24-hour timeline for a specific zone
  getZoneTimeline: (zoneId: string, date?: string) =>
    fetchAPI(`/api/predictions/zone/${zoneId}/timeline${date ? `?date_str=${date}` : ""}`),

  
  // Get prediction engine stats
  getStats: () => fetchAPI("/api/predictions/stats"),
  getOutlook: (hours = 4, limit = 6) => fetchAPI(`/api/predictions/outlook?hours=${hours}&limit=${limit}`),
};

// Crowd Density
export const crowdAPI = {
  getCurrentAll: () => fetchAPI("/api/crowd/zones/current"),
  getStats: () => fetchAPI("/api/crowd/stats"),
  getAlerts: () => fetchAPI("/api/crowd/alerts"),
  getHeatmap: () => fetchAPI("/api/crowd/heatmap"),
  getZoneForecast: (zoneId: string, date?: string) =>
    fetchAPI(`/api/crowd/zone/${zoneId}/forecast${date ? `?date_str=${date}` : ""}`),
  getZoneHistory: (zoneId: string, days = 7) =>
    fetchAPI(`/api/crowd/zone/${zoneId}/history?days=${days}`),
  submitReading: (zoneId: string, density: number, estimatedCount?: number, source = "manual") => {
    const params = new URLSearchParams({ density_level: String(density), source });
    if (estimatedCount !== undefined) params.append("estimated_count", String(estimatedCount));
    return fetchAPI(`/api/crowd/zone/${zoneId}/reading?${params}`, { method: "POST" });
  },
};

// Public Forms
export const crowdEventsAPI = {
  list: (includePast = false) => fetchAPI(`/api/crowd/events${includePast ? "?include_past=true" : ""}`),
  create: (data: { name: string; zoneId: string; startTime: string; endTime: string; expectedAttendance: number; notes?: string }) =>
    fetchAPI("/api/crowd/events", { method: "POST", body: JSON.stringify(data) }),
  remove: (id: string) => fetchAPI(`/api/crowd/events/${id}`, { method: "DELETE" }),
};

export const publicAPI = {
  submitContact: (data: {
    name: string; email: string; subject: string; message: string; phone?: string; website?: string
  }) => fetchAPI("/api/public/contact", { method: "POST", body: JSON.stringify(data), auth: false }),

  submitAccessRequest: (data: {
    name: string; email: string; organization: string; role: string; reason: string; phone?: string; website?: string
  }) => fetchAPI("/api/public/request", { method: "POST", body: JSON.stringify(data), auth: false }),

  listContacts: (status?: string) =>
    fetchAPI(`/api/public/contact${status ? `?status=${status}` : ""}`),
  listAccessRequests: (status?: string) =>
    fetchAPI(`/api/public/request${status ? `?status=${status}` : ""}`),
};
// Assistant (multilingual help chat – works signed in or anonymously)
export interface AssistantReply {
  reply: string;
  lang: string;
  intent: string;
  source: "rules" | "llm";
  suggestions: { intent: string; label: string }[];
  actions?: { label: string; href: string }[];
  generatedAt?: string | null;
}

export const assistantAPI = {
  chat: (data: { message?: string; lang?: string; intent?: string }): Promise<AssistantReply> =>
    fetchAPI("/api/assistant/chat", { method: "POST", body: JSON.stringify(data) }),
};
