import { Alert, Platform } from "react-native"

/** Simple cross-platform message and confirmation helpers. */
export function notify(title: string, message?: string) {
  if (Platform.OS === "web") {
    globalThis.alert?.(message ? `${title}\n\n${message}` : title)
    return
  }
  Alert.alert(title, message)
}

export function confirm(opts: { title: string; message: string; action: string; destructive?: boolean }): Promise<boolean> {
  if (Platform.OS === "web") {
    return Promise.resolve(globalThis.confirm?.(`${opts.title}\n\n${opts.message}`) ?? false)
  }
  return new Promise((resolve) =>
    Alert.alert(opts.title, opts.message, [
      { text: "Cancel", style: "cancel", onPress: () => resolve(false) },
      { text: opts.action, style: opts.destructive ? "destructive" : "default", onPress: () => resolve(true) },
    ]),
  )
}
