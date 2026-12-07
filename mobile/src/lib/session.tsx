import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react"
import { DEFAULT_API_URL, authAPI, configureApi } from "./api"
import { storage } from "./storage"
import type { LoginResponse, SessionUser } from "./types"

const SESSION_KEY = "janrakshai.session"
const SERVER_KEY = "janrakshai.server"

interface StoredSession {
  token: string
  user: SessionUser
  expiresAt: number
}

interface SessionState {
  ready: boolean
  user: SessionUser | null
  serverUrl: string
  signIn: (email: string, password: string) => Promise<SessionUser>
  signOut: () => Promise<void>
  setServerUrl: (url: string) => Promise<void>
}

const SessionContext = createContext<SessionState | null>(null)

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false)
  const [session, setSession] = useState<StoredSession | null>(null)
  const [serverUrl, setServer] = useState(DEFAULT_API_URL)

  const signOut = useCallback(async () => {
    configureApi({ token: null })
    setSession(null)
    await storage.remove(SESSION_KEY)
  }, [])

  useEffect(() => {
    configureApi({ onUnauthorized: () => void signOut() })
    ;(async () => {
      const savedServer = await storage.get(SERVER_KEY)
      if (savedServer) {
        setServer(savedServer)
        configureApi({ baseUrl: savedServer })
      }
      try {
        const raw = await storage.get(SESSION_KEY)
        const saved = raw ? (JSON.parse(raw) as StoredSession) : null
        if (saved?.token && saved.user && Date.now() < saved.expiresAt) {
          configureApi({ token: saved.token })
          setSession(saved)
        } else if (raw) {
          await storage.remove(SESSION_KEY)
        }
      } catch {
        await storage.remove(SESSION_KEY)
      }
      setReady(true)
    })()
  }, [signOut])

  const signIn = useCallback(async (email: string, password: string) => {
    const res: LoginResponse = await authAPI.login(email.trim(), password)
    const next: StoredSession = {
      token: res.token,
      user: res.user,
      // treat the token as expired a minute early
      expiresAt: Date.now() + Math.max(0, res.expiresIn - 60) * 1000,
    }
    configureApi({ token: res.token })
    await storage.set(SESSION_KEY, JSON.stringify(next))
    setSession(next)
    return res.user
  }, [])

  const setServerUrl = useCallback(async (url: string) => {
    const clean = url.trim().replace(/\/+$/, "") || DEFAULT_API_URL
    setServer(clean)
    configureApi({ baseUrl: clean })
    await storage.set(SERVER_KEY, clean)
  }, [])

  const value = useMemo<SessionState>(
    () => ({ ready, user: session?.user ?? null, serverUrl, signIn, signOut, setServerUrl }),
    [ready, session, serverUrl, signIn, signOut, setServerUrl],
  )
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
}

export function useSession() {
  const ctx = useContext(SessionContext)
  if (!ctx) throw new Error("useSession must be used inside SessionProvider")
  return ctx
}
