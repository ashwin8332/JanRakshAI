"use client"

import { useState, useEffect, useCallback, useMemo } from "react"
import CityMap, { type HeatPoint, type LatLng, type MapMarker, type MapPolygon, zonePoints } from "@/components/city-map"
import { titleCase } from "@/lib/format"
import Link from "next/link"
import { toast } from "sonner"
import { 
  Search,
  MapPin, 
  TrendingUp, 
  Clock, 
  AlertTriangle,
  ChevronDown,
  SlidersHorizontal,
  Bookmark,
  X,
  Layers,
  Info,
  RefreshCw,
  Shield,
  Users,
  Eye,
  Zap,
  Sun,
  Moon,
  ChevronRight,
  BarChart3,
  Activity
} from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { zonesAPI, hotspotsAPI, patrolsAPI, errorMessage } from "@/lib/api"
import type { Zone } from "@/app/api/index"

// Crime record from CSV
interface Crime {
  id: number
  timestamp: string
  hour: number
  dayOfWeek: number
  isWeekend: boolean
  month: number
  zoneId: string
  zoneType: string
  latitude: number
  longitude: number
  category: string
  subtype: string
  severity: number
  season: string
  weather: string
  isHoliday: boolean
  holidayName: string
}

// Crime summary stats
interface CrimeSummary {
  totalCrimes: number
  byCategory: Record<string, number>
  byZone: Record<string, { count: number; avgSeverity: number }>
  byHour: Record<string, number>
  bySeverity: Record<string, number>
  byWeather: Record<string, number>
}

// Processed zone with crime stats
interface ZoneWithStats extends Zone {
  crimeCount: number
  avgSeverity: number
  topCrime: string
  riskLevel: "high" | "medium" | "low"
  trend: string
}

type FilterStatus = "all" | "high" | "medium" | "low"
type SortBy = "risk" | "incidents" | "name"
type MapLayer = "heatmap" | "crimes" | "zones"

// Borivali bounds
const BORIVALI_BOUNDS = {
  north: 19.255,
  south: 19.210,
  west: 72.800,
  east: 72.875,
}
const BORIVALI_CENTER = { lat: 19.23, lng: 72.86 }

// Extract coordinates from zone coords field
function getZoneCenter(coords: any): { lat: number; lng: number } {
  if (!coords) return BORIVALI_CENTER
  
  try {
    // Handle array of [lat, lng] pairs (polygon)
    if (Array.isArray(coords) && coords.length > 0) {
      if (Array.isArray(coords[0])) {
        // Calculate centroid
        let sumLat = 0, sumLng = 0
        coords.forEach((point: number[]) => {
          sumLat += point[0] || 0
          sumLng += point[1] || 0
        })
        return {
          lat: sumLat / coords.length,
          lng: sumLng / coords.length
        }
      }
      // Single [lat, lng]
      return { lat: coords[0], lng: coords[1] }
    }
    
    // Handle {lat, lng} object
    if (typeof coords === 'object' && 'lat' in coords) {
      return { lat: coords.lat, lng: coords.lng }
    }
  } catch (e) {
    console.warn("Error parsing coords:", e)
  }
  
  return BORIVALI_CENTER
}

export default function HotspotAnalysis() {
  // Data state
  const [zones, setZones] = useState<ZoneWithStats[]>([])
  const [crimes, setCrimes] = useState<Crime[]>([])
  const [crimeSummary, setCrimeSummary] = useState<CrimeSummary | null>(null)
  const [selectedZone, setSelectedZone] = useState<ZoneWithStats | null>(null)
  
  // UI state
  const [searchQuery, setSearchQuery] = useState("")
  const [filterStatus, setFilterStatus] = useState<FilterStatus>("all")
  const [sortBy, setSortBy] = useState<SortBy>("risk")
  const [bookmarkedIds, setBookmarkedIds] = useState<string[]>([])
  const [activeLayer, setActiveLayer] = useState<MapLayer>("heatmap")
  
  // Loading state
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  
  // Map refs

  // Fetch all data
  const fetchData = useCallback(async () => {
    setIsLoading(true)
    setError(null)
    
    try {
      // Fetch zones from database and crime summary
      const [zonesData, summaryData, crimesData] = await Promise.all([
        zonesAPI.getAll(),
        hotspotsAPI.getCrimesSummary(),
        hotspotsAPI.getCrimes()
      ])
      
      
      // Process zones with crime stats
      const processedZones: ZoneWithStats[] = (zonesData || []).map((zone: Zone) => {
        const zoneStats = summaryData?.byZone?.[zone.zoneId] || { count: 0, avgSeverity: 0 }
        const riskScore = zone.riskBase || 0.5
        
        // Find top crime for this zone
        const zoneCrimes = crimesData?.filter((c: Crime) => c.zoneId === zone.zoneId) || []
        const crimeCategories: Record<string, number> = {}
        zoneCrimes.forEach((c: Crime) => {
          crimeCategories[c.subtype] = (crimeCategories[c.subtype] || 0) + 1
        })
        const topCrime = Object.entries(crimeCategories).sort((a, b) => b[1] - a[1])[0]?.[0] || "N/A"
        
        return {
          ...zone,
          crimeCount: zoneStats.count,
          avgSeverity: zoneStats.avgSeverity,
          topCrime: topCrime.replace(/_/g, " ").replace(/\b\w/g, l => l.toUpperCase()),
          riskLevel: riskScore >= 0.7 ? "high" : riskScore >= 0.4 ? "medium" : "low",
          trend: riskScore > 0.5 ? `+${Math.round((riskScore - 0.5) * 100)}%` : `-${Math.round((0.5 - riskScore) * 100)}%`
        }
      })
      
      // Sort by risk
      processedZones.sort((a, b) => (b.riskBase || 0) - (a.riskBase || 0))
      
      setZones(processedZones)
      setCrimes(crimesData || [])
      setCrimeSummary(summaryData)
      
      // Select first zone if none selected
      // Pre-select the riskiest zone on large screens only (on phones the panel would cover the map)
      if (processedZones.length > 0 && !selectedZone && window.innerWidth >= 1024) {
        setSelectedZone(processedZones[0])
        setBookmarkedIds([processedZones[0].id, processedZones[2]?.id].filter(Boolean))
      }
      
    } catch (err) {
      console.error("Error fetching hotspot data:", err)
      setError("Failed to load data. Please ensure the backend is running.")
    } finally {
      setIsLoading(false)
    }
  }, [selectedZone])

  useEffect(() => {
    fetchData()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // ── Map layers (free Leaflet / OpenStreetMap map) ─────────────────────
  const severityColor = (sev: number) =>
    sev >= 4 ? "#ef4444" : sev >= 3 ? "#f97316" : sev >= 2 ? "#eab308" : "#22c55e"
  const zoneColor = (level: string) => (level === "high" ? "#ef4444" : level === "medium" ? "#f59e0b" : "#22c55e")

  const heatPoints: HeatPoint[] = useMemo(
    () => (activeLayer === "heatmap" ? crimes.map((c) => [c.latitude, c.longitude, c.severity / 4] as HeatPoint) : []),
    [crimes, activeLayer],
  )

  const mapMarkers: MapMarker[] = useMemo(() => {
    if (activeLayer === "crimes") {
      return crimes.slice(0, 800).map((crime) => ({
        id: `crime-${crime.id}`,
        position: [crime.latitude, crime.longitude] as LatLng,
        color: severityColor(crime.severity),
        radius: 3 + crime.severity,
        popup: {
          title: titleCase(crime.subtype),
          subtitle: titleCase(crime.category),
          rows: [
            ["Date", (crime.timestamp || "").split(" ")[0] || "—"],
            ["Hour", `${String(crime.hour).padStart(2, "0")}:00`],
            ["Zone", titleCase(crime.zoneId)],
            ["Severity", `${crime.severity}/4`],
            ["Weather", titleCase(crime.weather)],
          ] as [string, string][],
        },
      }))
    }
    if (activeLayer === "zones") {
      return zones.flatMap((zone) => {
        const c = getZoneCenter(zone.coords)
        return [{
          id: `zone-${zone.id}`,
          position: [c.lat, c.lng] as LatLng,
          color: zoneColor(zone.riskLevel),
          radius: zone.id === selectedZone?.id ? 14 : 10,
          tooltip: `${zone.name} · ${Math.round((zone.riskBase || 0) * 100)}% risk`,
          onClick: () => setSelectedZone(zone),
        }]
      })
    }
    return []
  }, [crimes, zones, activeLayer, selectedZone?.id])

  const mapPolygons: MapPolygon[] = useMemo(
    () =>
      zones.map((zone) => ({
        id: `poly-${zone.id}`,
        points: zonePoints(zone.coords),
        color: zoneColor(zone.riskLevel),
        fillOpacity: zone.id === selectedZone?.id ? 0.35 : activeLayer === "zones" ? 0.18 : 0.05,
        tooltip: zone.name,
        onClick: () => setSelectedZone(zone),
      })),
    [zones, selectedZone?.id, activeLayer],
  )

  const mapFocus = useMemo(() => {
    if (!selectedZone) return null
    const c = getZoneCenter(selectedZone.coords)
    return { position: [c.lat, c.lng] as LatLng, zoom: 16 }
  }, [selectedZone])

  const [deploying, setDeploying] = useState(false)
  const deployPatrol = async (zone: ZoneWithStats) => {
    setDeploying(true)
    try {
      const points = zonePoints(zone.coords).slice(0, 6)
      const patrol = await patrolsAPI.create({
        zoneId: zone.zoneId,
        checkpoints: points.map(([lat, lng], i) => ({ id: i + 1, name: `${zone.name} - Point ${i + 1}`, lat, lng, zone: zone.id })),
        totalCheckpoints: points.length,
        routeData: { route_coords: points, patrolType: "Hotspot response" },
      })
      toast.success(`Patrol ${patrol.patrolNumber} created for ${zone.name}`, {
        description: "Assign officers to it from the Patrols page.",
      })
    } catch (err) {
      toast.error(errorMessage(err, "Could not create the patrol."))
    } finally {
      setDeploying(false)
    }
  }

  // Filter and sort zones
  const filteredZones = zones
    .filter(zone => {
      const matchesSearch = zone.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        zone.topCrime.toLowerCase().includes(searchQuery.toLowerCase()) ||
        zone.type.toLowerCase().includes(searchQuery.toLowerCase())
      const matchesFilter = filterStatus === "all" ||
        (filterStatus === "high" && zone.riskLevel === "high") ||
        (filterStatus === "medium" && zone.riskLevel === "medium") ||
        (filterStatus === "low" && zone.riskLevel === "low")
      return matchesSearch && matchesFilter
    })
    .sort((a, b) => {
      if (sortBy === "risk") return (b.riskBase || 0) - (a.riskBase || 0)
      if (sortBy === "incidents") return b.crimeCount - a.crimeCount
      return a.name.localeCompare(b.name)
    })

  const toggleBookmark = (id: string) => {
    setBookmarkedIds(prev => 
      prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]
    )
  }

  const getRiskColor = (level: string) => {
    if (level === "high") return "text-red-600 dark:text-red-400"
    if (level === "medium") return "text-amber-600 dark:text-amber-400"
    return "text-emerald-600 dark:text-emerald-400"
  }

  const getRiskBgColor = (level: string) => {
    if (level === "high") return "bg-red-500/20 border-red-500/30"
    if (level === "medium") return "bg-amber-500/20 border-amber-500/30"
    return "bg-emerald-500/20 border-emerald-500/30"
  }

  // Calculate stats
  const stats = {
    totalCrimes: crimeSummary?.totalCrimes || 0,
    highRiskZones: zones.filter(z => z.riskLevel === "high").length,
    avgSeverity: crimes.length > 0 
      ? (crimes.reduce((sum, c) => sum + c.severity, 0) / crimes.length).toFixed(1)
      : "0",
    topCategory: crimeSummary?.byCategory 
      ? Object.entries(crimeSummary.byCategory).sort((a, b) => b[1] - a[1])[0]?.[0] || "N/A"
      : "N/A"
  }

  // Time-of-day risk from the real hourly incident distribution
  const timeBasedRisk = (() => {
    const byHour = crimeSummary?.byHour ?? {}
    const buckets = [
      { time: "12 AM - 6 AM", hours: [0, 1, 2, 3, 4, 5] },
      { time: "6 AM - 12 PM", hours: [6, 7, 8, 9, 10, 11] },
      { time: "12 PM - 6 PM", hours: [12, 13, 14, 15, 16, 17] },
      { time: "6 PM - 12 AM", hours: [18, 19, 20, 21, 22, 23] },
    ].map((b) => ({ time: b.time, count: b.hours.reduce((s, h) => s + (byHour[String(h)] || 0), 0) }))
    const max = Math.max(1, ...buckets.map((b) => b.count))
    return buckets.map((b) => {
      const r = b.count / max
      return {
        time: b.time,
        risk: r >= 0.85 ? "High" : r >= 0.6 ? "Medium" : "Low",
        color: r >= 0.85 ? "destructive" : r >= 0.6 ? "warning" : "success",
      }
    })
  })()

  return (
    <div className="flex flex-col bg-background lg:h-[calc(100dvh-4rem)] lg:flex-row lg:overflow-hidden">
      {/* Left Sidebar */}
      <div className="order-2 flex w-full flex-shrink-0 flex-col border-t border-border bg-card lg:order-1 lg:w-80 lg:border-r lg:border-t-0">
        {/* Header */}
        <div className="p-4 border-b border-border">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <div className="h-8 w-8 rounded-lg bg-primary/20 flex items-center justify-center">
                <AlertTriangle className="h-4 w-4 text-primary" />
              </div>
              <span className="font-semibold text-foreground">Crime Hotspots</span>
            </div>
            <div className="flex gap-1">
              <Button variant="ghost" size="icon" className="h-8 w-8" onClick={fetchData} aria-label="Refresh data">
                <RefreshCw className={`h-4 w-4 ${isLoading ? "animate-spin" : ""}`} />
              </Button>
            </div>
          </div>

          {/* Quick Stats */}
          <div className="grid grid-cols-2 gap-2 mb-4">
            <div className="bg-muted/50 rounded-lg p-2">
              <p className="text-xs text-muted-foreground">Total Crimes</p>
              <p className="text-lg font-bold text-foreground">{stats.totalCrimes.toLocaleString()}</p>
            </div>
            <div className="bg-red-500/10 rounded-lg p-2">
              <p className="text-xs text-muted-foreground">High Risk Zones</p>
              <p className="text-lg font-bold text-red-600 dark:text-red-400">{stats.highRiskZones}</p>
            </div>
          </div>

          {/* Search */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <input
              type="text"
              placeholder="Search zones, crimes..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 bg-background border border-border rounded-lg text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary/50 focus:ring-1 focus:ring-primary/25"
            />
          </div>
        </div>

        {/* Filters */}
        <div className="p-4 border-b border-border">
          <div className="flex items-center gap-2 text-xs text-muted-foreground mb-3">
            <span>Filter:</span>
            <span className="ml-auto">Sort:</span>
          </div>
          <div className="flex items-center gap-2">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" className="gap-1 bg-transparent text-xs">
                  {filterStatus === "all" ? "All Zones" : `${filterStatus.charAt(0).toUpperCase() + filterStatus.slice(1)} Risk`}
                  <ChevronDown className="h-3 w-3" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                <DropdownMenuItem onClick={() => setFilterStatus("all")}>All Zones</DropdownMenuItem>
                <DropdownMenuItem onClick={() => setFilterStatus("high")}>High Risk</DropdownMenuItem>
                <DropdownMenuItem onClick={() => setFilterStatus("medium")}>Medium Risk</DropdownMenuItem>
                <DropdownMenuItem onClick={() => setFilterStatus("low")}>Low Risk</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" className="gap-1 bg-transparent text-xs">
                  {sortBy === "risk" ? "Risk" : sortBy === "incidents" ? "Incidents" : "Name"}
                  <ChevronDown className="h-3 w-3" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                <DropdownMenuItem onClick={() => setSortBy("risk")}>Risk Level</DropdownMenuItem>
                <DropdownMenuItem onClick={() => setSortBy("incidents")}>Incidents</DropdownMenuItem>
                <DropdownMenuItem onClick={() => setSortBy("name")}>Name</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            <Button
              variant="outline"
              size="sm"
              className="gap-1 ml-auto bg-transparent text-xs"
              aria-label="Reset filters"
              title="Reset filters"
              disabled={filterStatus === "all" && sortBy === "risk" && !searchQuery}
              onClick={() => { setFilterStatus("all"); setSortBy("risk"); setSearchQuery("") }}
            >
              <SlidersHorizontal className="h-3 w-3" /> Reset
            </Button>
          </div>
        </div>

        {/* Zone List */}
        <div className="max-h-[60vh] flex-1 overflow-y-auto lg:max-h-none">
          {isLoading ? (
            <div className="flex items-center justify-center h-full">
              <div className="text-center">
                <RefreshCw className="h-6 w-6 animate-spin mx-auto text-primary mb-2" />
                <p className="text-muted-foreground text-sm">Loading zones...</p>
              </div>
            </div>
          ) : error ? (
            <div className="p-4 text-center">
              <AlertTriangle className="h-8 w-8 mx-auto text-destructive mb-2" />
              <p className="text-sm text-muted-foreground">{error}</p>
              <Button size="sm" className="mt-3" onClick={fetchData}>Retry</Button>
            </div>
          ) : filteredZones.length === 0 ? (
            <div className="flex items-center justify-center h-full">
              <p className="text-muted-foreground text-sm">No zones found</p>
            </div>
          ) : (
            filteredZones.map((zone) => (
              <button
                key={zone.id}
                onClick={() => setSelectedZone(zone)}
                className={`w-full flex items-center gap-3 p-4 border-l-2 transition-all text-left ${
                  selectedZone?.id === zone.id 
                    ? "bg-primary/10 border-l-primary" 
                    : "border-l-transparent hover:bg-secondary/50"
                }`}
              >
                <div className={`flex h-10 w-10 items-center justify-center rounded-xl text-sm font-bold ${getRiskBgColor(zone.riskLevel)} border`}>
                  <span className={getRiskColor(zone.riskLevel)}>{Math.round((zone.riskBase || 0.5) * 100)}</span>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-foreground truncate">{zone.name}</p>
                  <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                    <span>{zone.crimeCount} incidents</span>
                    <span className="text-muted-foreground/50">•</span>
                    <span className={getRiskColor(zone.riskLevel)}>{zone.type}</span>
                  </p>
                </div>
                <div
                  onClick={(e) => {
                    e.stopPropagation()
                    toggleBookmark(zone.id)
                  }}
                  className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                    bookmarkedIds.includes(zone.id) 
                      ? "text-primary" 
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Bookmark className={`h-4 w-4 ${bookmarkedIds.includes(zone.id) ? "fill-current" : ""}`} />
                </div>
              </button>
            ))
          )}
        </div>

        {/* Layer Controls */}
        <div className="p-4 border-t border-border">
          <p className="text-xs text-muted-foreground mb-2">Map Layer</p>
          <div className="flex gap-2">
            <Button
              variant={activeLayer === "heatmap" ? "default" : "outline"}
              size="sm"
              onClick={() => setActiveLayer("heatmap")}
              className="flex-1"
            >
              <Layers className="h-3 w-3 mr-1" />
              Heat
            </Button>
            <Button
              variant={activeLayer === "crimes" ? "default" : "outline"}
              size="sm"
              onClick={() => setActiveLayer("crimes")}
              className="flex-1"
            >
              <MapPin className="h-3 w-3 mr-1" />
              Crimes
            </Button>
            <Button
              variant={activeLayer === "zones" ? "default" : "outline"}
              size="sm"
              onClick={() => setActiveLayer("zones")}
              className="flex-1"
            >
              <TrendingUp className="h-3 w-3 mr-1" />
              Zones
            </Button>
          </div>
        </div>

        {/* Crime Distribution */}
        {crimeSummary && (
          <div className="p-4 border-t border-border max-h-40 overflow-y-auto">
            <p className="text-xs font-medium text-foreground mb-3 flex items-center gap-2">
              <BarChart3 className="h-3 w-3 text-primary" />
              Crime Categories
            </p>
            <div className="space-y-2">
              {Object.entries(crimeSummary.byCategory)
                .sort((a, b) => b[1] - a[1])
                .slice(0, 5)
                .map(([category, count]) => (
                  <div key={category} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-foreground capitalize">{category.replace(/_/g, " ")}</span>
                      <span className="text-muted-foreground">{count}</span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                      <div 
                        className="h-full rounded-full bg-primary"
                        style={{ width: `${(count / stats.totalCrimes) * 100}%` }}
                      />
                    </div>
                  </div>
                ))}
            </div>
          </div>
        )}
      </div>

      {/* Map Area */}
      <div className="relative order-1 h-[55vh] min-h-[320px] flex-1 bg-muted/30 lg:order-2 lg:h-auto">
        <CityMap
          className="absolute inset-0 rounded-none border-0"
          center={[BORIVALI_CENTER.lat, BORIVALI_CENTER.lng]}
          zoom={14}
          heat={heatPoints}
          heatRadius={22}
          markers={mapMarkers}
          polygons={mapPolygons}
          focus={mapFocus}
          ariaLabel="Crime hotspot map"
        />

        {isLoading && !error && (
          <div className="absolute inset-x-0 top-3 z-[500] flex justify-center">
            <div className="flex items-center gap-2 rounded-full border border-border bg-card/95 px-3 py-1.5 text-xs text-muted-foreground shadow">
              <RefreshCw className="h-3.5 w-3.5 animate-spin" /> Loading data…
            </div>
          </div>
        )}

        {error && (
          <div className="absolute inset-0 z-[600] flex items-center justify-center bg-background/80 p-4">
            <div className="max-w-md rounded-lg border border-destructive/50 bg-card p-6 text-center">
              <AlertTriangle className="mx-auto mb-4 h-12 w-12 text-destructive" />
              <h3 className="mb-2 text-lg font-semibold text-foreground">Couldn&apos;t load hotspot data</h3>
              <p className="mb-4 text-sm text-muted-foreground">{error}</p>
              <Button onClick={fetchData}>Try again</Button>
            </div>
          </div>
        )}

        {/* Selected Zone Detail Panel */}
        {selectedZone && (
          <div className="absolute left-3 right-3 top-3 z-[700] sm:left-6 sm:right-auto sm:top-6 sm:w-80">
            <div className="bg-card rounded-xl border border-border shadow-2xl overflow-hidden">
              {/* Header */}
              <div className="p-4 border-b border-border">
                <div className="flex items-start gap-3">
                  <div className={`h-12 w-12 rounded-xl flex items-center justify-center border ${getRiskBgColor(selectedZone.riskLevel)}`}>
                    <span className={`text-lg font-bold ${getRiskColor(selectedZone.riskLevel)}`}>
                      {Math.round((selectedZone.riskBase || 0.5) * 100)}
                    </span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="text-sm font-semibold text-foreground truncate">{selectedZone.name}</h3>
                    <p className={`text-xs mt-0.5 ${getRiskColor(selectedZone.riskLevel)}`}>
                      {selectedZone.riskLevel.charAt(0).toUpperCase() + selectedZone.riskLevel.slice(1)} Risk Zone
                    </p>
                    <p className="text-xs text-muted-foreground mt-0.5">Type: {selectedZone.type}</p>
                  </div>
                  <button 
                    onClick={() => setSelectedZone(null)}
                    className="p-1 rounded-lg hover:bg-secondary text-muted-foreground"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Stats Grid */}
              <div className="grid grid-cols-3 gap-2 p-4 border-b border-border">
                <div className="text-center">
                  <AlertTriangle className="h-4 w-4 mx-auto text-muted-foreground mb-1" />
                  <p className="text-lg font-bold text-foreground">{selectedZone.crimeCount}</p>
                  <p className="text-xs text-muted-foreground">Incidents</p>
                </div>
                <div className="text-center">
                  <Activity className="h-4 w-4 mx-auto text-muted-foreground mb-1" />
                  <p className="text-lg font-bold text-foreground">{selectedZone.avgSeverity.toFixed(1)}</p>
                  <p className="text-xs text-muted-foreground">Avg Severity</p>
                </div>
                <div className="text-center">
                  <TrendingUp className={`h-4 w-4 mx-auto mb-1 ${selectedZone.trend.startsWith("+") ? "text-red-600 dark:text-red-400" : "text-emerald-600 dark:text-emerald-400"}`} />
                  <p className={`text-lg font-bold ${selectedZone.trend.startsWith("+") ? "text-red-600 dark:text-red-400" : "text-emerald-600 dark:text-emerald-400"}`}>
                    {selectedZone.trend}
                  </p>
                  <p className="text-xs text-muted-foreground">vs. city baseline</p>
                </div>
              </div>

              {/* Zone Metadata */}
              <div className="p-4 space-y-3">
                <h4 className="text-xs font-medium text-foreground flex items-center gap-2">
                  <Info className="h-3 w-3" />
                  Zone Details
                </h4>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <Users className="h-3 w-3 text-muted-foreground" />
                    <span className="text-muted-foreground">Population:</span>
                    <span className="text-foreground font-medium">{selectedZone.popDensity?.toLocaleString() || "N/A"}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Eye className="h-3 w-3 text-muted-foreground" />
                    <span className="text-muted-foreground">CCTV:</span>
                    <span className="text-foreground font-medium">{((selectedZone.cctvDensity || 0) * 100).toFixed(0)}%</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Zap className="h-3 w-3 text-muted-foreground" />
                    <span className="text-muted-foreground">Lighting:</span>
                    <span className="text-foreground font-medium">{((selectedZone.lighting || 0) * 100).toFixed(0)}%</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Shield className="h-3 w-3 text-muted-foreground" />
                    <span className="text-muted-foreground">Police:</span>
                    <span className="text-foreground font-medium">{((selectedZone.policeScore || 0) * 100).toFixed(0)}%</span>
                  </div>
                </div>
                
                <div className="pt-2 border-t border-border">
                  <p className="text-xs text-muted-foreground">
                    Top crime: <span className="text-foreground font-medium">{selectedZone.topCrime}</span>
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    Patrol frequency: <span className="text-foreground font-medium">{selectedZone.patrolFreq || 0}x daily</span>
                  </p>
                </div>
              </div>

              {/* Actions */}
              <div className="px-4 pb-4 flex gap-2">
                <Button variant="outline" size="sm" className="flex-1 bg-transparent" asChild>
                  <Link href="/admin/patrols">AI forecast</Link>
                </Button>
                <Button size="sm" className="flex-1" onClick={() => deployPatrol(selectedZone)} disabled={deploying}>
                  {deploying ? <RefreshCw className="h-3 w-3 mr-1 animate-spin" /> : <Shield className="h-3 w-3 mr-1" />}
                  Deploy Patrol
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Map Legend */}
        <div className="absolute bottom-6 left-3 z-[500] hidden rounded-xl border border-border bg-card/95 p-4 backdrop-blur sm:left-6 sm:block">
          <p className="text-xs font-medium text-foreground mb-3">Risk Level</p>
          <div className="flex items-center gap-4 text-xs">
            <div className="flex items-center gap-2">
              <div className="h-3 w-3 rounded-full bg-emerald-400" />
              <span className="text-muted-foreground">Low (&lt;40%)</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="h-3 w-3 rounded-full bg-amber-400" />
              <span className="text-muted-foreground">Medium (40-70%)</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="h-3 w-3 rounded-full bg-red-400" />
              <span className="text-muted-foreground">High (&gt;70%)</span>
            </div>
          </div>
        </div>

        {/* Time-Based Risk Card */}
        <div className="absolute bottom-6 right-6 bg-card/95 backdrop-blur border border-border rounded-xl p-4 w-56 z-20">
          <p className="text-xs font-medium text-foreground mb-3 flex items-center gap-2">
            <Clock className="h-3 w-3 text-primary" />
            Time-Based Risk
          </p>
          <div className="space-y-2">
            {timeBasedRisk.map((slot) => (
              <div key={slot.time} className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  {slot.time.includes("12 AM") || slot.time.includes("6 PM") ? (
                    <Moon className="h-3 w-3 text-muted-foreground" />
                  ) : (
                    <Sun className="h-3 w-3 text-muted-foreground" />
                  )}
                  <span className="text-muted-foreground">{slot.time}</span>
                </div>
                <span className={`font-medium px-2 py-0.5 rounded-full text-[10px] ${
                  slot.color === "destructive" ? "bg-red-500/20 text-red-600 dark:text-red-400" :
                  slot.color === "warning" ? "bg-amber-500/20 text-amber-600 dark:text-amber-400" :
                  "bg-emerald-500/20 text-emerald-600 dark:text-emerald-400"
                }`}>
                  {slot.risk}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* AI Prediction Badge */}
        <div className="absolute top-14 right-6 bg-primary/10 border border-primary/20 rounded-xl p-4 max-w-xs z-20">
          <div className="flex items-start gap-3">
            <div className="h-8 w-8 rounded-lg bg-primary/20 flex items-center justify-center flex-shrink-0">
              <TrendingUp className="h-4 w-4 text-primary" />
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
