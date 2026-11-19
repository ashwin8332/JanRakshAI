import "./globals.css" // first: declares the cascade-layer order before any Astryx CSS
import React from "react"
import type { Metadata, Viewport } from "next"
import { Analytics } from "@vercel/analytics/next"
import { Providers } from "@/components/providers"
import PWARegister from "@/components/pwa-register"
import AssistantWidget from "@/components/assistant-widget"
import InstallPrompt from "@/components/install-prompt"

export const metadata: Metadata = {
  title: {
    default: "JanRakshAI - Police Command Center",
    template: "%s | JanRakshAI",
  },
  description: "AI-Powered Crime Prediction & Patrol Management System",
  applicationName: "JanRakshAI",
  appleWebApp: {
    capable: true,
    title: "JanRakshAI",
    statusBarStyle: "black-translucent",
  },
  icons: {
    icon: [{ url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
  formatDetection: { telephone: false },
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f1f1f1" },
    { media: "(prefers-color-scheme: dark)", color: "#1b1b1b" },
  ],
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <Providers>
          {children}
          <AssistantWidget />
          <InstallPrompt />
        </Providers>
        <PWARegister />
        {/* Vercel Web Analytics – only injected on Vercel deployments */}
        {process.env.VERCEL && <Analytics />}
      </body>
    </html>
  )
}
