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
import { ArrowRight, Bot, Languages, Mic, MicOff, Send, Volume2, X } from "lucide-react"
import { Drawer } from "@astryxdesign/core/Drawer"
import { VStack, HStack } from "@astryxdesign/core/Stack"
import { Heading, Text } from "@astryxdesign/core/Text"
import { Button } from "@astryxdesign/core/Button"
import { IconButton } from "@astryxdesign/core/IconButton"
import { Icon } from "@astryxdesign/core/Icon"
import { Selector } from "@astryxdesign/core/Selector"
import { TextInput } from "@astryxdesign/core/TextInput"
import { Spinner } from "@astryxdesign/core/Spinner"
import { ChatMessage, ChatMessageBubble } from "@astryxdesign/core/Chat"
import { BrandMark } from "@/components/brand"
import { assistantAPI, errorMessage, type AssistantReply } from "@/lib/api"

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
  actions?: { label: string; href: string }[]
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
  const listRef = useRef<HTMLElement>(null)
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
        setMessages((m) => [...m, { id: ++idRef.current, role: "bot", text: res.reply, lang: res.lang, actions: res.actions }])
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

  const submit = (e?: React.FormEvent) => {
    e?.preventDefault()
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
        <IconButton
          label="Open JanRakshAI assistant"
          tooltip="Assistant"
          variant="primary"
          size="lg"
          elevation="high"
          icon={<Icon icon={Bot} size="md" />}
          onClick={() => setOpen(true)}
          className={`fixed right-4 z-[1000] rounded-full ${aboveBottomNav ? "bottom-24 lg:bottom-6" : "bottom-6"}`}
        />
      )}
      <Drawer isOpen={open} onOpenChange={setOpen} label="JanRakshAI assistant" width={420} hasScrim={false} experimental={{ isFullWidthOnMobile: true }}>
        <VStack gap={0} height="100%">
          <HStack gap={3} vAlign="center" padding={3} className="border-b border-border">
            <BrandMark size={32} />
            <VStack gap={0} className="min-w-0 flex-1">
              <Heading level={4}>Assistant</Heading>
              <Text type="supporting" maxLines={1}>13 Indian languages · emergency 112</Text>
            </VStack>
            <Selector
              label="Reply language"
              isLabelHidden
              size="sm"
              value={lang}
              onChange={changeLang}
              startIcon={Languages}
              width={130}
              options={LANGS.map((l) => ({ value: l.code, label: l.native }))}
            />
            <IconButton label="Close assistant" variant="ghost" size="sm" icon={<Icon icon={X} size="sm" />} onClick={() => setOpen(false)} />
          </HStack>

          <VStack ref={listRef} gap={3} padding={4} isScrollable className="flex-1" aria-live="polite">
            {messages.map((m) => (
              <ChatMessage key={m.id} sender={m.role === "user" ? "user" : "assistant"}>
                <ChatMessageBubble
                  metadata={
                    m.role === "bot" && (canSpeak || m.actions?.length) ? (
                      <HStack gap={1} wrap="wrap" vAlign="center">
                        {m.actions?.map((a) => (
                          <Button key={a.href + a.label} label={a.label} variant="secondary" size="sm" href={a.href} endContent={<Icon icon={ArrowRight} size="xsm" />} onClick={() => setOpen(false)} />
                        ))}
                        {canSpeak && <IconButton label="Read aloud" variant="ghost" size="sm" icon={<Icon icon={Volume2} size="xsm" />} onClick={() => speak(m)} />}
                      </HStack>
                    ) : undefined
                  }
                >
                  <Text type="body" dir="auto" className="whitespace-pre-line">{m.text}</Text>
                </ChatMessageBubble>
              </ChatMessage>
            ))}
            {busy && <Spinner size="sm" label="Thinking" />}
          </VStack>

          <VStack gap={2} padding={3} className="border-t border-border pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            {suggestions.length > 0 && (
              <HStack gap={1} wrap="wrap">
                {suggestions.map((sg) => (
                  <Button key={sg.intent} label={sg.label} variant="secondary" size="sm" isDisabled={busy} onClick={() => send({ intent: sg.intent }, sg.label)} />
                ))}
              </HStack>
            )}
            <form onSubmit={submit}>
              <HStack gap={2} vAlign="center">
                <TextInput
                  ref={inputRef}
                  label="Message"
                  isLabelHidden
                  value={input}
                  onChange={setInput}
                  placeholder={current.placeholder}
                  width="100%"
                  autoComplete="off"
                />
                {canListen && (
                  <IconButton
                    label={listening ? "Stop listening" : "Speak your question"}
                    variant={listening ? "destructive" : "secondary"}
                    icon={<Icon icon={listening ? MicOff : Mic} size="sm" />}
                    onClick={toggleListening}
                  />
                )}
                <IconButton label="Send" type="submit" variant="primary" icon={<Icon icon={Send} size="sm" />} isDisabled={busy || !input.trim()} />
              </HStack>
            </form>
          </VStack>
        </VStack>
      </Drawer>
    </>
  )
}
