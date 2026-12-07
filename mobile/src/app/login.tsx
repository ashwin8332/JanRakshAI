import { useState } from "react"
import { KeyboardAvoidingView, Platform, Pressable, Text, View } from "react-native"
import { Redirect, router } from "expo-router"
import { Ionicons } from "@expo/vector-icons"
import { Banner, Body, Button, Card, Field, H1, Screen } from "@/components/ui"
import { authAPI, errorMessage } from "@/lib/api"
import { useSession } from "@/lib/session"
import { useTheme } from "@/lib/theme"

export default function Login() {
  const t = useTheme()
  const { ready, user, signIn, serverUrl, setServerUrl } = useSession()
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [busy, setBusy] = useState<"login" | "demo" | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [showServer, setShowServer] = useState(false)
  const [server, setServer] = useState(serverUrl)

  if (ready && user) return <Redirect href="/home" />

  const applyServer = async () => {
    if (server.trim() !== serverUrl) await setServerUrl(server)
  }

  const login = async (e: string, p: string, kind: "login" | "demo") => {
    setBusy(kind)
    setError(null)
    try {
      await applyServer()
      await signIn(e, p)
      router.replace("/home")
    } catch (err) {
      setError(errorMessage(err, "Sign-in failed. Check your email and password."))
    } finally {
      setBusy(null)
    }
  }

  const demoLogin = async () => {
    setBusy("demo")
    setError(null)
    try {
      await applyServer()
      const demo = await authAPI.demo()
      if (!demo.enabled || !demo.accounts || !demo.password) throw new Error("Demo accounts are turned off on this server.")
      await login(demo.accounts.officer, demo.password, "demo")
    } catch (err) {
      setError(errorMessage(err))
      setBusy(null)
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: t.bg }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Screen header={false}>
        <View style={{ alignItems: "center", gap: 10, marginTop: 24, marginBottom: 8 }}>
          <View style={{ width: 72, height: 72, borderRadius: 20, backgroundColor: t.accent, alignItems: "center", justifyContent: "center" }}>
            <Ionicons name="shield-checkmark" size={40} color={t.accentText} />
          </View>
          <H1>JanRakshAI Patrol</H1>
          <Body subtle style={{ textAlign: "center" }}>Field app for patrol units: your route, alerts, SOS and field FIRs.</Body>
        </View>

        <Card>
          <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="username" placeholder="name@department.gov.in" />
          <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="password" textContentType="password" onSubmitEditing={() => login(email, password, "login")} />
          {error ? <Banner tone="error" text={error} /> : null}
          <Button label="Sign in" variant="primary" icon="log-in-outline" loading={busy === "login"} disabled={!!busy || !email || !password} onPress={() => login(email, password, "login")} />
          <Button label="Try the demo patrol account" icon="person-outline" loading={busy === "demo"} disabled={!!busy} onPress={demoLogin} />
        </Card>

        <Pressable accessibilityRole="button" onPress={() => {
            setServer(serverUrl)
            setShowServer((s) => !s)
          }} style={{ alignSelf: "center", padding: 8 }}>
          <Text style={{ color: t.subtle, fontSize: 13 }}>Server: {serverUrl || "this website"} {showServer ? "▲" : "▼"}</Text>
        </Pressable>
        {showServer ? (
          <Card>
            <Field label="Server address" value={server} onChangeText={setServer} autoCapitalize="none" autoCorrect={false} keyboardType="url" placeholder="https://your-backend.vercel.app" />
            <Body subtle>
              The JanRakshAI backend URL. On a real phone use your computer’s network address (for example http://192.168.1.20:8000), not localhost. The Android emulator reaches your computer at http://10.0.2.2:8000.
            </Body>
            <Button label="Save server" onPress={applyServer} />
          </Card>
        ) : null}
      </Screen>
    </KeyboardAvoidingView>
  )
}
