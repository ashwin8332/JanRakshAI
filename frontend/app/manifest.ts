import type { MetadataRoute } from "next"

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "JanRakshAI – Police Command Center",
    short_name: "JanRakshAI",
    description: "AI-powered crime prediction and patrol management for police command centers and field units.",
    start_url: "/login?source=pwa",
    scope: "/",
    display: "standalone",
    display_override: ["standalone", "minimal-ui"],
    orientation: "any",
    background_color: "#f1f1f1",
    theme_color: "#1b1b1b",
    categories: ["productivity", "utilities"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Command Center", url: "/admin", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Patrol Unit", url: "/patrol", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "File FIR", url: "/patrol/fir", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  }
}
