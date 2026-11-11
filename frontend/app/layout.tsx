import React from "react"
import type { Metadata, Viewport } from "next"
import { Inter } from "next/font/google"
import { Analytics } from "@vercel/analytics/next"
import { Toaster } from "sonner"
import { ThemeProvider } from "@/components/theme-provider"
import PWARegister from "@/components/pwa-register"
import AssistantWidget from "@/components/assistant-widget"
import InstallPrompt from "@/components/install-prompt"
import "./globals.css"

const inter = Inter({ subsets: ["latin"], variable: "--font-sans", display: "swap" })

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
    icon: [{ url: "/icon.svg", type: "image/svg+xml" }, { url: "/icons/icon-192.png", sizes: "192x192" }],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
  formatDetection: { telephone: false },
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f7fb" },
    { media: "(prefers-color-scheme: dark)", color: "#0b1020" },
  ],
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${inter.variable} font-sans antialiased`}>
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
          {children}
          <AssistantWidget />
          <InstallPrompt />
          <Toaster richColors closeButton position="top-right" theme="system" />
        </ThemeProvider>
        <PWARegister />
        {/* Vercel Web Analytics – only injected on Vercel deployments */}
        {process.env.VERCEL && <Analytics />}
      </body>
    </html>
  )
}
