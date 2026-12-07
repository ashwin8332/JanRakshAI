import { Redirect } from "expo-router"
import { View } from "react-native"
import { Loading } from "@/components/ui"
import { useSession } from "@/lib/session"
import { useTheme } from "@/lib/theme"

export default function Index() {
  const { ready, user } = useSession()
  const t = useTheme()
  if (!ready) {
    return (
      <View style={{ flex: 1, justifyContent: "center", backgroundColor: t.bg }}>
        <Loading />
      </View>
    )
  }
  return <Redirect href={user ? "/home" : "/login"} />
}
