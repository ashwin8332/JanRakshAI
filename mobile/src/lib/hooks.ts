import { useCallback, useEffect, useRef, useState } from "react"
import { AppState } from "react-native"
import { useFocusEffect } from "expo-router"
import * as Location from "expo-location"
import { errorMessage } from "./api"

/**
 * Load data when the screen gains focus, optionally poll while it stays
 * focused and the app is in the foreground.
 */
export function useApi<T>(loader: () => Promise<T>, opts: { pollMs?: number } = {}) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const loaderRef = useRef(loader)
  useEffect(() => {
    loaderRef.current = loader
  })

  const reload = useCallback(async () => {
    setLoading(true)
    try {
      setData(await loaderRef.current())
      setError(null)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [])

  useFocusEffect(
    useCallback(() => {
      reload()
      if (!opts.pollMs) return
      const id = setInterval(() => {
        if (AppState.currentState === "active") reload()
      }, opts.pollMs)
      return () => clearInterval(id)
    }, [reload, opts.pollMs]),
  )

  return { data, setData, error, loading, reload }
}

/** Ask for location permission and read one accurate fix. */
export async function getCurrentCoords(): Promise<{ lat: number; lng: number }> {
  const { status } = await Location.requestForegroundPermissionsAsync()
  if (status !== "granted") throw new Error("Location permission was denied. Allow it in Settings to share your position.")
  const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High })
  return { lat: pos.coords.latitude, lng: pos.coords.longitude }
}

/** Current hour, refreshed every minute. */
export function useHour() {
  const [hour, setHour] = useState(new Date().getHours())
  useEffect(() => {
    const id = setInterval(() => setHour(new Date().getHours()), 60_000)
    return () => clearInterval(id)
  }, [])
  return hour
}
