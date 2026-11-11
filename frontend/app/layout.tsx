import React from "react"
import type { Metadata, Viewport } from 'next'
import { Inter } from 'next/font/google'
import Script from 'next/script'
import { Analytics } from '@vercel/analytics/next'
import './globals.css'

const inter = Inter({ subsets: ["latin"], variable: "--font-sans" });

export const metadata: Metadata = {
  title: {
    default: "JanRakshAI - Police Command Center",
    template: "%s | JanRakshAI",
  },
  description: "AI-Powered Crime Prediction & Patrol Management System",
  applicationName: "JanRakshAI",
}

export const viewport: Viewport = {
  themeColor: "#0f172a",
  colorScheme: "dark",
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;

  return (
    <html lang="en" suppressHydrationWarning className="dark">
      <body className={`${inter.variable} font-sans antialiased`}>
        {children}
        {/* Vercel Web Analytics – only injected on Vercel deployments */}
        {process.env.VERCEL && <Analytics />}
        {apiKey && (
          <Script
            src={`https://maps.googleapis.com/maps/api/js?key=${apiKey}&libraries=marker,visualization`}
            strategy="afterInteractive"
          />
        )}
      </body>
    </html>
  )
}