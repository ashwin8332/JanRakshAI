"use client"

import { useEffect, useState } from "react"

export type UserRole = "ADMIN" | "OFFICER"

export interface SessionUser {
  id: string
  email: string
  name?: string | null
  rank?: string | null
  badge?: string | null
  role: UserRole
  status: string
}

export interface Session {
  token: string
  user: SessionUser
  expiresAt: number
}

const STORAGE_KEY = "janrakshai.session"
const CHANGE_EVENT = "janrakshai:session"

function read(): Session | null {
  if (typeof window === "undefined") return null
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const session = JSON.parse(raw) as Session
    if (!session?.token || !session?.user || Date.now() >= session.expiresAt) {
      window.localStorage.removeItem(STORAGE_KEY)
      return null
    }
    return session
  } catch {
    return null
  }
}

export function getSession(): Session | null {
  return read()
}

export function getToken(): string | null {
  return read()?.token ?? null
}

export function saveSession(data: { token: string; expiresIn: number; user: SessionUser }) {
  const session: Session = {
    token: data.token,
    user: data.user,
    // refresh a minute early to avoid using a token right as it expires
    expiresAt: Date.now() + Math.max(0, data.expiresIn - 60) * 1000,
  }
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(session))
  } catch {
    // storage unavailable (private mode) – session lasts for this page only
  }
  window.dispatchEvent(new Event(CHANGE_EVENT))
}

export function updateSessionUser(user: SessionUser) {
  const session = read()
  if (!session) return
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...session, user }))
  } catch {
    // ignore
  }
  window.dispatchEvent(new Event(CHANGE_EVENT))
}

export function clearSession() {
  try {
    window.localStorage.removeItem(STORAGE_KEY)
  } catch {
    // ignore
  }
  window.dispatchEvent(new Event(CHANGE_EVENT))
}

export function homeFor(role: UserRole | undefined) {
  return role === "ADMIN" ? "/admin" : "/patrol"
}

/** Only allow same-site relative redirects after login (prevents open redirects). */
export function safeNext(next: string | null | undefined): string | null {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/login")) return null
  return next
}

export function initials(user: Pick<SessionUser, "name" | "email"> | null | undefined) {
  const source = user?.name?.trim() || user?.email || "?"
  const parts = source.split(/[\s@._-]+/).filter(Boolean)
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || "?"
}

/** React hook: current session, kept in sync across tabs. `undefined` until read on the client. */
export function useSession(): Session | null | undefined {
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  useEffect(() => {
    const sync = () => setSession(read())
    sync()
    window.addEventListener(CHANGE_EVENT, sync)
    window.addEventListener("storage", sync)
    return () => {
      window.removeEventListener(CHANGE_EVENT, sync)
      window.removeEventListener("storage", sync)
    }
  }, [])
  return session
}
