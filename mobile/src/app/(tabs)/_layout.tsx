import { Redirect, router } from "expo-router"
import { Tabs } from "expo-router/js-tabs"
import { Pressable, type ColorValue } from "react-native"
import { Ionicons } from "@expo/vector-icons"
import { useSession } from "@/lib/session"
import { useTheme } from "@/lib/theme"

type IconName = React.ComponentProps<typeof Ionicons>["name"]

function TabIcon({ name, color, size }: { name: IconName; color: ColorValue; size: number }) {
  return <Ionicons name={name} color={color as string} size={size} />
}

function icon(name: IconName) {
  return function Icon({ color, size }: { color: ColorValue; size: number }) {
    return <TabIcon name={name} color={color} size={size} />
  }
}

export default function TabsLayout() {
  const { ready, user } = useSession()
  const t = useTheme()
  if (ready && !user) return <Redirect href="/login" />

  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: t.card },
        headerTintColor: t.text,
        tabBarStyle: { backgroundColor: t.card, borderTopColor: t.border },
        tabBarActiveTintColor: t.accent,
        tabBarInactiveTintColor: t.subtle,
        sceneStyle: { backgroundColor: t.bg },
        headerRight: () => (
          <Pressable accessibilityRole="button" accessibilityLabel="Open the assistant" onPress={() => router.push("/assistant")} style={{ paddingHorizontal: 16 }} hitSlop={8}>
            <Ionicons name="chatbubbles-outline" size={22} color={t.text} />
          </Pressable>
        ),
      }}
    >
      <Tabs.Screen name="home" options={{ title: "Shift", tabBarIcon: icon("shield-checkmark-outline") }} />
      <Tabs.Screen name="route" options={{ title: "Route", tabBarIcon: icon("map-outline") }} />
      <Tabs.Screen name="fir" options={{ title: "Field FIR", tabBarIcon: icon("document-text-outline") }} />
      <Tabs.Screen name="alerts" options={{ title: "Alerts", tabBarIcon: icon("notifications-outline") }} />
      <Tabs.Screen name="history" options={{ title: "History", tabBarIcon: icon("time-outline") }} />
    </Tabs>
  )
}
