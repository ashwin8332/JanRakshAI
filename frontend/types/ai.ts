import type { Driver } from "@/components/page-states"

export interface LikelyCrime {
  crime: string
  category: string
  share: number
  expectedSeverity: number
}

export interface OutlookZone {
  zoneId: string
  zoneName: string
  zoneType: string
  hour: number
  time: string
  riskLevel: string
  combinedRisk: number
  confidence: number
  predictedCategory: string
  likelyCrimes: LikelyCrime[]
  drivers: Driver[]
  basis: string
  covered: boolean
}

export interface Outlook {
  generatedAt: string
  hours: number
  zones: OutlookZone[]
  coverageGaps: string[]
}

export interface CrowdEstimate {
  zoneId: string
  zoneName: string
  zoneType: string
  lat: number
  lng: number
  density: number
  estimatedCount: number
  capacity: number
  areaHectares: number
  riskLevel: string
  confidence: number
  basis: "model" | "event" | "field"
  basisText: string
  drivers: Driver[]
  factors: string[]
  events: string[]
  fieldReading: { densityLevel: number; source: string; minutesAgo: number; estimatedCount?: number | null } | null
}

export interface CrowdEvent {
  id: string
  name: string
  zoneId: string
  zoneName: string | null
  startTime: string
  endTime: string
  expectedAttendance: number
  notes?: string | null
}
