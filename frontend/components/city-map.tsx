"use client"

/**
 * CityMap – free, key-less interactive map
 * ----------------------------------------
 * Leaflet + OpenStreetMap data with CARTO's dark basemap (no API key, no
 * billing). Supports a heatmap layer, circle markers, polylines (routes) and
 * polygons (zones). Popups are built with DOM text nodes, never innerHTML, so
 * database content cannot inject markup.
 *
 * Tiles can be swapped with NEXT_PUBLIC_MAP_TILE_URL / NEXT_PUBLIC_MAP_ATTRIBUTION.
 */

import { useEffect, useRef, useState } from "react"
import { useTheme } from "next-themes"
import type * as Leaflet from "leaflet"
import "leaflet/dist/leaflet.css"
import { cn } from "@/lib/utils"

export type LatLng = [number, number]

export interface MapPopup {
  title: string
  subtitle?: string
  rows?: [string, string][]
  badge?: { text: string; color: string }
}

export interface MapMarker {
  id: string
  position: LatLng
  color: string
  radius?: number
  popup?: MapPopup
  tooltip?: string
  onClick?: () => void
}

export interface MapPolyline {
  id: string
  points: LatLng[]
  color: string
  weight?: number
  dashed?: boolean
}

export interface MapPolygon {
  id: string
  points: LatLng[]
  color: string
  fillOpacity?: number
  popup?: MapPopup
  tooltip?: string
  onClick?: () => void
}

export type HeatPoint = [number, number, number] // lat, lng, intensity 0..1

interface CityMapProps {
  className?: string
  center?: LatLng
  zoom?: number
  markers?: MapMarker[]
  polylines?: MapPolyline[]
  polygons?: MapPolygon[]
  heat?: HeatPoint[]
  heatRadius?: number
  /** Fit the view to all drawn layers whenever the data changes */
  fitToData?: boolean
  /** Pan/zoom to this point when it changes */
  focus?: { position: LatLng; zoom?: number } | null
  ariaLabel?: string
}

const DEFAULT_CENTER: LatLng = [19.225, 72.85] // North-west Mumbai (Borivali / Kandivali)
// CARTO basemaps: free, no API key. Dark ("dark_all") and light ("light_all") follow the app theme.
const TILE_URL_OVERRIDE = process.env.NEXT_PUBLIC_MAP_TILE_URL
const tileUrl = (theme: string | undefined) =>
  TILE_URL_OVERRIDE ||
  `https://{s}.basemaps.cartocdn.com/${theme === "light" ? "light_all" : "dark_all"}/{z}/{x}/{y}{r}.png`
const ATTRIBUTION =
  process.env.NEXT_PUBLIC_MAP_ATTRIBUTION ||
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'

function buildPopup(p: MapPopup): HTMLElement {
  const root = document.createElement("div")
  root.className = "jr-popup"
  const title = document.createElement("div")
  title.className = "jr-popup-title"
  title.textContent = p.title
  root.appendChild(title)
  if (p.subtitle) {
    const sub = document.createElement("div")
    sub.className = "jr-popup-subtitle"
    sub.textContent = p.subtitle
    root.appendChild(sub)
  }
  if (p.badge) {
    const badge = document.createElement("span")
    badge.className = "jr-popup-badge"
    badge.textContent = p.badge.text
    badge.style.color = p.badge.color
    badge.style.borderColor = p.badge.color
    root.appendChild(badge)
  }
  for (const [label, value] of p.rows ?? []) {
    const row = document.createElement("div")
    row.className = "jr-popup-row"
    const l = document.createElement("span")
    l.textContent = label
    const v = document.createElement("strong")
    v.textContent = value
    row.append(l, v)
    root.appendChild(row)
  }
  return root
}

const validPoint = (p: unknown): p is LatLng =>
  Array.isArray(p) && p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]) &&
  Math.abs(p[0] as number) <= 90 && Math.abs(p[1] as number) <= 180

export default function CityMap({
  className,
  center = DEFAULT_CENTER,
  zoom = 14,
  markers = [],
  polylines = [],
  polygons = [],
  heat = [],
  heatRadius = 28,
  fitToData = false,
  focus = null,
  ariaLabel = "City map",
}: CityMapProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<Leaflet.Map | null>(null)
  const LRef = useRef<typeof Leaflet | null>(null)
  const dataLayerRef = useRef<Leaflet.LayerGroup | null>(null)
  const heatLayerRef = useRef<Leaflet.Layer | null>(null)
  const tileLayerRef = useRef<Leaflet.TileLayer | null>(null)
  const { resolvedTheme } = useTheme()
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const [tilesBlocked, setTilesBlocked] = useState(false)

  // Initialise once (Leaflet touches `window`, so it is loaded on the client only)
  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const L = (await import("leaflet")).default
        ;(window as unknown as { L: typeof Leaflet }).L = L
        await import("leaflet.heat")
        if (cancelled || !containerRef.current || mapRef.current) return
        LRef.current = L
        const map = L.map(containerRef.current, {
          center,
          zoom,
          zoomControl: true,
          attributionControl: true,
          preferCanvas: true,
        })
        tileLayerRef.current = L.tileLayer(tileUrl(document.documentElement.classList.contains("dark") ? "dark" : "light"), {
          attribution: ATTRIBUTION, maxZoom: 19, subdomains: "abcd",
        }).addTo(map)
        // Detect networks that block the basemap so users get an explanation, not a grey box
        let loaded = 0
        let errors = 0
        tileLayerRef.current.on("tileload", () => {
          loaded++
          setTilesBlocked(false)
        })
        tileLayerRef.current.on("tileerror", () => {
          errors++
          if (errors >= 4 && loaded === 0) setTilesBlocked(true)
        })
        dataLayerRef.current = L.layerGroup().addTo(map)
        mapRef.current = map
        setReady(true)
      } catch (err) {
        console.error("Map failed to load", err)
        if (!cancelled) setFailed(true)
      }
    })()
    return () => {
      cancelled = true
      mapRef.current?.remove()
      mapRef.current = null
      dataLayerRef.current = null
      heatLayerRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Switch basemap with the app theme
  useEffect(() => {
    if (!ready || !tileLayerRef.current || !resolvedTheme) return
    tileLayerRef.current.setUrl(tileUrl(resolvedTheme))
  }, [ready, resolvedTheme])

  // Keep the map sized correctly when its container changes size (tabs, sidebars)
  useEffect(() => {
    if (!ready || !containerRef.current || typeof ResizeObserver === "undefined") return
    const ro = new ResizeObserver(() => mapRef.current?.invalidateSize())
    ro.observe(containerRef.current)
    return () => ro.disconnect()
  }, [ready])

  // Vector layers
  useEffect(() => {
    const L = LRef.current
    const map = mapRef.current
    const group = dataLayerRef.current
    if (!ready || !L || !map || !group) return
    group.clearLayers()
    const bounds: LatLng[] = []

    for (const pg of polygons) {
      const pts = pg.points.filter(validPoint)
      if (pts.length < 3) continue
      const layer = L.polygon(pts, {
        color: pg.color, weight: 1.5, fillColor: pg.color, fillOpacity: pg.fillOpacity ?? 0.18,
      })
      if (pg.popup) layer.bindPopup(buildPopup(pg.popup))
      if (pg.tooltip) layer.bindTooltip(pg.tooltip, { sticky: true })
      if (pg.onClick) layer.on("click", pg.onClick)
      layer.addTo(group)
      bounds.push(...pts)
    }
    for (const pl of polylines) {
      const pts = pl.points.filter(validPoint)
      if (pts.length < 2) continue
      L.polyline(pts, { color: pl.color, weight: pl.weight ?? 4, opacity: 0.9, dashArray: pl.dashed ? "6 8" : undefined })
        .addTo(group)
      bounds.push(...pts)
    }
    for (const m of markers) {
      if (!validPoint(m.position)) continue
      const layer = L.circleMarker(m.position, {
        radius: m.radius ?? 7, color: "#0b1220", weight: 1.5, fillColor: m.color, fillOpacity: 0.95,
      })
      if (m.popup) layer.bindPopup(buildPopup(m.popup))
      if (m.tooltip) layer.bindTooltip(m.tooltip)
      if (m.onClick) layer.on("click", m.onClick)
      layer.addTo(group)
      bounds.push(m.position)
    }

    if (fitToData && bounds.length > 0) {
      map.fitBounds(L.latLngBounds(bounds), { padding: [30, 30], maxZoom: 16 })
    }
  }, [ready, markers, polylines, polygons, fitToData])

  // Heat layer
  useEffect(() => {
    const L = LRef.current as (typeof Leaflet & { heatLayer?: (pts: HeatPoint[], opts: object) => Leaflet.Layer }) | null
    const map = mapRef.current
    if (!ready || !L || !map) return
    if (heatLayerRef.current) {
      map.removeLayer(heatLayerRef.current)
      heatLayerRef.current = null
    }
    const pts = heat.filter((h) => validPoint(h) && Number.isFinite(h[2]))
    if (!pts.length || !L.heatLayer) return
    heatLayerRef.current = L.heatLayer(pts, {
      radius: heatRadius,
      blur: Math.round(heatRadius * 0.8),
      maxZoom: 17,
      max: 1,
      gradient: { 0.2: "#2563eb", 0.4: "#22c55e", 0.6: "#eab308", 0.8: "#f97316", 1: "#ef4444" },
    }).addTo(map)
    if (fitToData && !markers.length && !polygons.length && !polylines.length) {
      map.fitBounds(L.latLngBounds(pts.map((p) => [p[0], p[1]] as LatLng)), { padding: [30, 30], maxZoom: 16 })
    }
  }, [ready, heat, heatRadius, fitToData, markers.length, polygons.length, polylines.length])

  // External focus requests
  useEffect(() => {
    if (!ready || !focus || !validPoint(focus.position)) return
    mapRef.current?.flyTo(focus.position, focus.zoom ?? 16, { duration: 0.6 })
  }, [ready, focus])

  return (
    <div className={cn("relative isolate overflow-hidden rounded-xl border border-border bg-muted", className)}>
      <div ref={containerRef} className="absolute inset-0" role="region" aria-label={ariaLabel} />
      {!ready && !failed && (
        <div className="absolute inset-0 flex items-center justify-center text-sm text-muted-foreground">
          <span className="animate-pulse">Loading map…</span>
        </div>
      )}
      {tilesBlocked && !failed && (
        <div className="pointer-events-none absolute inset-x-0 top-2 z-[450] flex justify-center px-3">
          <span className="rounded-full border border-border bg-card/95 px-3 py-1 text-[11px] text-muted-foreground shadow">
            Street map unavailable on this network. Data layers are still shown.
          </span>
        </div>
      )}
      {failed && (
        <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-muted-foreground">
          The map could not be loaded. Check your internet connection and refresh the page.
        </div>
      )}
    </div>
  )
}

export function riskColor(score: number) {
  if (score >= 0.7) return "#ef4444"
  if (score >= 0.5) return "#f97316"
  if (score >= 0.3) return "#eab308"
  return "#22c55e"
}

export function levelColor(level: string | undefined) {
  switch ((level || "").toLowerCase()) {
    case "critical":
      return "#ef4444"
    case "high":
      return "#f97316"
    case "medium":
      return "#eab308"
    default:
      return "#22c55e"
  }
}

export function zoneCenter(coords: unknown): LatLng | null {
  const pts = Array.isArray(coords) ? coords.filter(validPoint) : []
  if (!pts.length) return null
  return [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length]
}

export function zonePoints(coords: unknown): LatLng[] {
  return Array.isArray(coords) ? (coords.filter(validPoint) as LatLng[]) : []
}
