// Same-origin by default: Next.js proxies /api/* to the backend (see next.config.mjs).
// Set NEXT_PUBLIC_API_URL only if the browser should call the backend directly.
const API_BASE = (process.env.NEXT_PUBLIC_API_URL || "").replace(/\/+$/, "");

export class APIError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "APIError";
    this.status = status;
  }
}

async function fetchAPI(endpoint: string, options: RequestInit = {}) {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${endpoint}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...options.headers,
      },
    });
  } catch {
    throw new APIError("Unable to reach the JanRakshAI API. Please check your connection.", 0);
  }

  if (!res.ok) {
    let message = `API error: ${res.status}`;
    try {
      const body = await res.json();
      if (typeof body?.detail === "string") message = body.detail;
      else if (Array.isArray(body?.detail) && body.detail[0]?.msg) message = body.detail[0].msg;
    } catch {
      // non-JSON error body
    }
    throw new APIError(message, res.status);
  }

  if (res.status === 204) return null;
  return res.json();
}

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
  acknowledge: (id: string, officerId?: string) => 
    fetchAPI(`/api/alerts/${id}/acknowledge${officerId ? `?officer_id=${encodeURIComponent(officerId)}` : ""}`, { method: "POST" }),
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
    name: string; 
    rank?: string; 
    badge?: string; 
    phone?: string 
  }) => fetchAPI("/api/officers/invite", { method: "POST", body: JSON.stringify(data) }),
  update: (id: string, data: any) => 
    fetchAPI(`/api/officers/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  delete: (id: string) => fetchAPI(`/api/officers/${id}`, { method: "DELETE" }),
};

// Hotspots & Crime Data
export const hotspotsAPI = {
  getData: () => fetchAPI("/api/hotspots/data"),
  getAllCoordinates: () => fetchAPI("/api/hotspots/all-coordinates"),
  getCrimes: () => fetchAPI("/api/hotspots/crimes"),
  getCrimesSummary: () => fetchAPI("/api/hotspots/crimes/summary"),
  getStats: () => fetchAPI("/api/hotspots/stats"),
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
export const publicAPI = {
  submitContact: (data: {
    name: string; email: string; subject: string; message: string; phone?: string
  }) => fetchAPI("/api/public/contact", { method: "POST", body: JSON.stringify(data) }),

  submitAccessRequest: (data: {
    name: string; email: string; organization: string; role: string; reason: string; phone?: string
  }) => fetchAPI("/api/public/request", { method: "POST", body: JSON.stringify(data) }),

  listContacts: (status?: string) =>
    fetchAPI(`/api/public/contact${status ? `?status=${status}` : ""}`),
  listAccessRequests: (status?: string) =>
    fetchAPI(`/api/public/request${status ? `?status=${status}` : ""}`),
};