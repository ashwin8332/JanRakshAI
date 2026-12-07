import { useRef, useState } from "react"
import { KeyboardAvoidingView, Platform, ScrollView, Text, TextInput, View, type ScrollViewInstance } from "react-native"
import { Button, Chip, Row } from "@/components/ui"
import { assistantAPI, errorMessage } from "@/lib/api"
import { useTheme } from "@/lib/theme"

interface Message {
  from: "me" | "bot"
  text: string
}

const LANGS: [string, string][] = [
  ["auto", "Auto"],
  ["en", "English"],
  ["hi", "हिन्दी"],
  ["mr", "मराठी"],
  ["bn", "বাংলা"],
  ["ta", "தமிழ்"],
  ["te", "తెలుగు"],
  ["gu", "ગુજરાતી"],
  ["kn", "ಕನ್ನಡ"],
  ["ml", "മലയാളം"],
  ["pa", "ਪੰਜਾਬੀ"],
  ["or", "ଓଡ଼ିଆ"],
  ["ur", "اردو"],
  ["as", "অসমীয়া"],
]

/** The backend's multilingual assistant: shift briefings, zone questions, alerts and FIRs from live data. */
export default function Assistant() {
  const t = useTheme()
  const [lang, setLang] = useState("auto")
  const [input, setInput] = useState("")
  const [busy, setBusy] = useState(false)
  const [messages, setMessages] = useState<Message[]>([
    { from: "bot", text: "Ask about your shift, a zone by name, open alerts or FIRs, in any of 13 Indian languages." },
  ])
  const [suggestions, setSuggestions] = useState<{ intent: string; label: string }[]>([
    { intent: "briefing", label: "Shift briefing" },
    { intent: "alerts", label: "Open alerts" },
  ])
  const scroll = useRef<ScrollViewInstance>(null)

  const send = async (payload: { message?: string; intent?: string }, shown: string) => {
    setMessages((m) => [...m, { from: "me", text: shown }])
    setInput("")
    setBusy(true)
    try {
      const res = await assistantAPI.chat({ ...payload, lang })
      setMessages((m) => [...m, { from: "bot", text: res.reply }])
      setSuggestions(res.suggestions ?? [])
    } catch (err) {
      setMessages((m) => [...m, { from: "bot", text: errorMessage(err) }])
    } finally {
      setBusy(false)
      setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 50)
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: t.bg }} behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={90}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8, padding: 12 }}>
        {LANGS.map(([code, label]) => (
          <Chip key={code} label={label} selected={lang === code} onPress={() => setLang(code)} />
        ))}
      </ScrollView>
      <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={{ padding: 12, gap: 10 }}>
        {messages.map((m, i) => (
          <View
            key={i}
            style={{
              alignSelf: m.from === "me" ? "flex-end" : "flex-start",
              maxWidth: "85%",
              backgroundColor: m.from === "me" ? t.accent : t.card,
              borderColor: t.border,
              borderWidth: m.from === "me" ? 0 : 1,
              borderRadius: 14,
              padding: 12,
            }}
          >
            <Text style={{ color: m.from === "me" ? t.accentText : t.text, fontSize: 15, lineHeight: 22 }}>{m.text}</Text>
          </View>
        ))}
        {busy ? <Text style={{ color: t.subtle }}>Thinking…</Text> : null}
      </ScrollView>
      {suggestions.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 12, paddingBottom: 8 }}>
          {suggestions.map((s) => (
            <Chip key={s.intent + s.label} label={s.label} onPress={() => !busy && send({ intent: s.intent }, s.label)} />
          ))}
        </ScrollView>
      ) : null}
      <Row gap={8} style={{ padding: 12, borderTopWidth: 1, borderTopColor: t.border, backgroundColor: t.card }}>
        <TextInput
          value={input}
          onChangeText={setInput}
          placeholder="Type a question"
          placeholderTextColor={t.subtle}
          onSubmitEditing={() => input.trim() && send({ message: input.trim() }, input.trim())}
          returnKeyType="send"
          style={{ flex: 1, minHeight: 44, borderRadius: 10, borderWidth: 1, borderColor: t.border, paddingHorizontal: 12, color: t.text, backgroundColor: t.bg, fontSize: 16 }}
          accessibilityLabel="Question for the assistant"
        />
        <Button label="Send" variant="primary" icon="send" disabled={busy || !input.trim()} onPress={() => send({ message: input.trim() }, input.trim())} />
      </Row>
    </KeyboardAvoidingView>
  )
}
