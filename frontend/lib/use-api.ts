"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { errorMessage } from "@/lib/api"

/**
 * Load data from the API with loading / error state, manual reload and
 * optional polling. Stale responses from earlier calls are ignored, and
 * polling pauses while the tab is hidden.
 */
export function useApi<T>(fetcher: () => Promise<T>, deps: unknown[] = [], options: { pollMs?: number } = {}) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null)
  const callId = useRef(0)
  const fetcherRef = useRef(fetcher)
  fetcherRef.current = fetcher

  const load = useCallback(async (silent = false) => {
    const id = ++callId.current
    if (!silent) setLoading(true)
    try {
      const result = await fetcherRef.current()
      if (id !== callId.current) return
      setData(result)
      setError(null)
      setUpdatedAt(new Date())
    } catch (err) {
      if (id !== callId.current) return
      setError(errorMessage(err, "Could not load data."))
    } finally {
      if (id === callId.current) setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)

  useEffect(() => {
    if (!options.pollMs) return
    const id = setInterval(() => {
      if (document.visibilityState === "visible") load(true)
    }, options.pollMs)
    return () => clearInterval(id)
  }, [options.pollMs, load])

  return { data, error, loading, updatedAt, reload: () => load(), setData }
}
