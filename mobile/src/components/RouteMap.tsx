import { useEffect, useRef } from "react"
import { StyleSheet, View } from "react-native"
import MapView, { Marker, Polygon, Polyline } from "react-native-maps"
import { useTheme } from "@/lib/theme"
import type { Patrol } from "@/lib/types"

export interface MapStop {
  name?: string
  detail?: string
  lat: number
  lng: number
}

/** Native map (Apple Maps on iOS, Google Maps on Android) with zone, route, stops and the unit's last position. */
export function RouteMap({ patrol, stops, done }: { patrol: Patrol; stops: MapStop[]; done: number }) {
  const t = useTheme()
  const ref = useRef<MapView>(null)

  const zone = (patrol.zone?.coords ?? [])
    .filter((c) => Array.isArray(c) && Number.isFinite(c[0]) && Number.isFinite(c[1]))
    .map(([lat, lng]) => ({ latitude: lat, longitude: lng }))
  const route = stops.map((s) => ({ latitude: s.lat, longitude: s.lng }))
  const me = patrol.currentLat != null && patrol.currentLng != null ? { latitude: patrol.currentLat, longitude: patrol.currentLng } : null

  const all = [...zone, ...route, ...(me ? [me] : [])]

  useEffect(() => {
    if (!all.length) return
    const id = setTimeout(() => ref.current?.fitToCoordinates(all, { edgePadding: { top: 40, right: 40, bottom: 40, left: 40 }, animated: false }), 300)
    return () => clearTimeout(id)
    // Re-fit only when the number of points changes, not on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [all.length])

  const first = all[0] ?? { latitude: 19.07, longitude: 72.83 }

  return (
    <View style={[styles.wrap, { borderColor: t.border }]}>
      <MapView
        ref={ref}
        style={StyleSheet.absoluteFill}
        initialRegion={{ ...first, latitudeDelta: 0.02, longitudeDelta: 0.02 }}
        showsUserLocation
        showsMyLocationButton
        accessibilityLabel="Your patrol route"
      >
        {zone.length > 2 ? <Polygon coordinates={zone} strokeColor={t.accent} fillColor={t.accent + "1A"} strokeWidth={2} /> : null}
        {route.length > 1 ? <Polyline coordinates={route} strokeColor={t.accent} strokeWidth={4} lineDashPattern={[8, 6]} /> : null}
        {stops.map((s, i) => (
          <Marker
            key={`${i}-${s.lat}-${s.lng}`}
            coordinate={{ latitude: s.lat, longitude: s.lng }}
            title={`${i + 1}. ${s.name ?? `Stop ${i + 1}`}`}
            description={i < done ? "Visited" : i === done ? "Next stop" : s.detail}
            pinColor={i < done ? "green" : i === done ? "orange" : "red"}
          />
        ))}
        {me ? <Marker coordinate={me} title="Last shared position" pinColor="blue" /> : null}
      </MapView>
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { height: 380, borderRadius: 14, overflow: "hidden", borderWidth: StyleSheet.hairlineWidth },
})
