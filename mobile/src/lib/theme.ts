import { useColorScheme } from "react-native"

const light = {
  bg: "#F4F6F9",
  card: "#FFFFFF",
  muted: "#EEF1F5",
  border: "#DDE2EA",
  text: "#0F172A",
  subtle: "#5B6575",
  accent: "#1D4ED8",
  accentText: "#FFFFFF",
  danger: "#DC2626",
  success: "#15803D",
  warning: "#B45309",
}

const dark: typeof light = {
  bg: "#0B1018",
  card: "#141B26",
  muted: "#1C2533",
  border: "#273244",
  text: "#E8EDF5",
  subtle: "#98A3B5",
  accent: "#5B8DEF",
  accentText: "#0B1018",
  danger: "#F05252",
  success: "#34C77B",
  warning: "#F0A93B",
}

export type Theme = typeof light

export function useTheme(): Theme {
  return useColorScheme() === "dark" ? dark : light
}

/** Colour for a risk level or alert priority coming from the API. */
export function levelColor(level: string | undefined, t: Theme): string {
  switch ((level || "").toUpperCase()) {
    case "CRITICAL":
    case "VERY HIGH":
    case "VERY_HIGH":
      return t.danger
    case "HIGH":
      return "#EA580C"
    case "MEDIUM":
    case "MODERATE":
      return t.warning
    default:
      return t.success
  }
}
