"use client"

/**
 * JanRakshAI Assistant widget
 * ---------------------------
 * Floating multilingual help chat. Talks to /api/assistant/chat (built into
 * the backend – no third-party API or key). Voice input and read-aloud use the
 * browser's built-in Web Speech API when available (free, on-device/browser).
 */

import React, { useCallback, useEffect, useRef, useState } from "react"
import { usePathname } from "next/navigation"
import { Bot, Languages, Loader2, Mic, MicOff, Send, Volume2, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { assistantAPI, errorMessage, type AssistantReply } from "@/lib/api"
import { cn } from "@/lib/utils"

const LANGS: { code: string; native: string; speech: string; placeholder: string }[] = [
  { code: "auto", native: "Auto", speech: "en-IN", placeholder: "Ask a question…" },
  { code: "en", native: "English", speech: "en-IN", placeholder: "Ask a question…" },
  { code: "hi", native: "हिन्दी", speech: "hi-IN", placeholder: "अपना सवाल लिखें…" },
  { code: "bn", native: "বাংলা", speech: "bn-IN", placeholder: "আপনার প্রশ্ন লিখুন…" },
  { code: "mr", native: "मराठी", speech: "mr-IN", placeholder: "तुमचा प्रश्न लिहा…" },
  { code: "te", native: "తెలుగు", speech: "te-IN", placeholder: "మీ ప్రశ్న టైప్ చేయండి…" },
  { code: "ta", native: "தமிழ்", speech: "ta-IN", placeholder: "உங்கள் கேள்வியை உள்ளிடவும்…" },
  { code: "gu", native: "ગુજરાતી", speech: "gu-IN", placeholder: "તમારો પ્રશ્ન લખો…" },
  { code: "kn", native: "ಕನ್ನಡ", speech: "kn-IN", placeholder: "ನಿಮ್ಮ ಪ್ರಶ್ನೆ ಟೈಪ್ ಮಾಡಿ…" },
  { code: "ml", native: "മലയാളം", speech: "ml-IN", placeholder: "നിങ്ങളുടെ ചോദ്യം ടൈപ്പ് ചെയ്യുക…" },
  { code: "pa", native: "ਪੰਜਾਬੀ", speech: "pa-IN", placeholder: "ਆਪਣਾ ਸਵਾਲ ਲਿਖੋ…" },
  { code: "or", native: "ଓଡ଼ିଆ", speech: "or-IN", placeholder: "ଆପଣଙ୍କ ପ୍ରଶ୍ନ ଲେଖନ୍ତୁ…" },
  { code: "ur", native: "اردو", speech: "ur-IN", placeholder: "اپنا سوال لکھیں…" },
  { code: "as", native: "অসমীয়া", speech: "as-IN", placeholder: "আপোনাৰ প্ৰশ্ন লিখক…" },
]

const LANG_KEY = "janrakshai.assistantLang"

interface Message {
  id: number
  role: "user" | "bot"
  text: string
  lang?: string
}

type SpeechRecognitionLike = {
  lang: string
  interimResults: boolean
  maxAlternatives: number
  onresult: ((e: { results: { 0: { transcript: string } }[] }) => void) | null
  onerror: (() => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
}

function getRecognition(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === "undefined") return null
  const w = window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike; webkitSpeechRecognition?: new () => SpeechRecognitionLike }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

export default function AssistantWidget() {
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const [lang, setLang] = useState("auto")
  const [messages, setMessages] = useState<Message[]>([])
  const [suggestions, setSuggestions] = useState<AssistantReply["suggestions"]>([])
  const [input, setInput] = useState("")
  const [busy, setBusy] = useState(false)
  const [listening, setListening] = useState(false)
  const [canSpeak, setCanSpeak] = useState(false)
  const [canListen, setCanListen] = useState(false)
  const idRef = useRef(0)
  const listRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null)

  useEffect(() => {
    try {
      const saved = localStorage.getItem(LANG_KEY)
      if (saved && LANGS.some((l) => l.code === saved)) setLang(saved)
    } catch {
      // ignore
    }
    setCanSpeak(typeof window !== "undefined" && "speechSynthesis" in window)
    setCanListen(!!getRecognition())
  }, [])

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" })
  }, [messages, busy])

  const send = useCallback(
    async (payload: { message?: string; intent?: string; lang?: string }, display?: string) => {
      if (busy) return
      const text = display ?? payload.message ?? ""
      if (text) setMessages((m) => [...m, { id: ++idRef.current, role: "user", text }])
      setBusy(true)
      try {
        const res = await assistantAPI.chat({ lang, ...payload })
        setMessages((m) => [...m, { id: ++idRef.current, role: "bot", text: res.reply, lang: res.lang }])
        setSuggestions(res.suggestions)
      } catch (err) {
        setMessages((m) => [...m, { id: ++idRef.current, role: "bot", text: errorMessage(err, "The assistant is unavailable right now. In an emergency call 112.") }])
      } finally {
        setBusy(false)
      }
    },
    [busy, lang],
  )

  // Greet in the chosen language when first opened
  useEffect(() => {
    if (open && messages.length === 0 && !busy) send({ intent: "help" })
    if (open) setTimeout(() => inputRef.current?.focus(), 50)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const changeLang = (code: string) => {
    setLang(code)
    // Re-introduce the assistant in the newly chosen language
    if (open && code !== "auto") send({ intent: "help", lang: code })
    try {
      localStorage.setItem(LANG_KEY, code)
    } catch {
      // ignore
    }
  }

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const text = input.trim()
    if (!text) return
    setInput("")
    send({ message: text.slice(0, 1000) })
  }

  const speak = (msg: Message) => {
    if (!canSpeak) return
    window.speechSynthesis.cancel()
    const utter = new SpeechSynthesisUtterance(msg.text.replace(/•/g, ""))
    utter.lang = LANGS.find((l) => l.code === msg.lang)?.speech ?? "en-IN"
    window.speechSynthesis.speak(utter)
  }

  const toggleListening = () => {
    const Recognition = getRecognition()
    if (!Recognition) return
    if (listening) {
      recognitionRef.current?.stop()
      return
    }
    const rec = new Recognition()
    rec.lang = LANGS.find((l) => l.code === lang)?.speech ?? "en-IN"
    rec.interimResults = false
    rec.maxAlternatives = 1
    rec.onresult = (e) => {
      const transcript = e.results?.[0]?.[0]?.transcript?.trim()
      if (transcript) send({ message: transcript })
    }
    rec.onerror = () => setListening(false)
    rec.onend = () => setListening(false)
    recognitionRef.current = rec
    setListening(true)
    rec.start()
  }

  const current = LANGS.find((l) => l.code === lang) ?? LANGS[0]
  const aboveBottomNav = pathname?.startsWith("/patrol")

  return (
    <>
      {!open && (
        <button
          onClick={() => setOpen(true)}
          className={cn(
            "fixed right-4 z-[1000] flex h-14 w-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-xl shadow-primary/30 transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/40",
            aboveBottomNav ? "bottom-24 lg:bottom-6" : "bottom-6",
          )}
          aria-label="Open JanRakshAI assistant"
        >
          <Bot className="h-6 w-6" />
        </button>
      )}

      {open && (
        <section
          role="dialog"
          aria-label="JanRakshAI assistant"
          className="fixed inset-0 z-[1000] flex flex-col bg-card text-card-foreground sm:inset-auto sm:bottom-6 sm:right-6 sm:h-[600px] sm:max-h-[calc(100dvh-3rem)] sm:w-[400px] sm:rounded-2xl sm:border sm:border-border sm:shadow-2xl"
        >
          <header className="flex items-center gap-3 border-b border-border px-4 py-3" style={{ paddingTop: "max(0.75rem, env(safe-area-inset-top))" }}>
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/15 text-primary">
              <Bot className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">JanRakshAI Assistant</p>
              <p className="truncate text-xs text-muted-foreground">13 Indian languages · emergency 112</p>
            </div>
            <label className="relative flex items-center" title="Reply language">
              <Languages className="pointer-events-none absolute left-2 h-4 w-4 text-muted-foreground" />
              <select
                value={lang}
                onChange={(e) => changeLang(e.target.value)}
                className="h-9 max-w-[120px] appearance-none rounded-lg border border-border bg-background pl-7 pr-2 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                aria-label="Reply language"
              >
                {LANGS.map((l) => (
                  <option key={l.code} value={l.code}>{l.native}</option>
                ))}
              </select>
            </label>
            <Button variant="ghost" size="icon" onClick={() => setOpen(false)} aria-label="Close assistant">
              <X className="h-5 w-5" />
            </Button>
          </header>

          <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-4" aria-live="polite">
            {messages.map((m) => (
              <div key={m.id} className={cn("flex", m.role === "user" ? "justify-end" : "justify-start")}>
                <div
                  dir="auto"
                  className={cn(
                    "max-w-[85%] whitespace-pre-line rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed",
                    m.role === "user" ? "rounded-br-sm bg-primary text-primary-foreground" : "rounded-bl-sm bg-muted text-foreground",
                  )}
                >
                  {m.text}
                  {m.role === "bot" && canSpeak && (
                    <button
                      onClick={() => speak(m)}
                      className="mt-1.5 flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground"
                      aria-label="Read aloud"
                    >
                      <Volume2 className="h-3.5 w-3.5" /> Listen
                    </button>
                  )}
                </div>
              </div>
            ))}
            {busy && (
              <div className="flex justify-start">
                <div className="flex items-center gap-2 rounded-2xl rounded-bl-sm bg-muted px-3.5 py-2.5 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" />
                </div>
              </div>
            )}
          </div>

          {suggestions.length > 0 && (
            <div className="flex gap-2 overflow-x-auto border-t border-border px-4 py-2">
              {suggestions.map((s) => (
                <button
                  key={s.intent}
                  onClick={() => send({ intent: s.intent }, s.label)}
                  disabled={busy}
                  dir="auto"
                  className="shrink-0 rounded-full border border-border bg-background px-3 py-1.5 text-xs text-foreground transition-colors hover:border-primary hover:text-primary disabled:opacity-50"
                >
                  {s.label}
                </button>
              ))}
            </div>
          )}

          <form
            onSubmit={submit}
            className="flex items-center gap-2 border-t border-border p-3"
            style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
          >
            {canListen && (
              <Button
                type="button"
                variant={listening ? "destructive" : "outline"}
                size="icon"
                onClick={toggleListening}
                aria-label={listening ? "Stop voice input" : "Speak your question"}
                title={`Voice input (${current.native})`}
              >
                {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              </Button>
            )}
            <input
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={current.placeholder}
              maxLength={1000}
              dir="auto"
              className="h-10 min-w-0 flex-1 rounded-lg border border-border bg-background px-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              aria-label="Message"
            />
            <Button type="submit" size="icon" disabled={busy || !input.trim()} aria-label="Send">
              <Send className="h-4 w-4" />
            </Button>
          </form>
        </section>
      )}
    </>
  )
}
