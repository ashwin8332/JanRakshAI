"use client"

import * as React from "react"
import NextLink from "next/link"
import { ThemeProvider as NextThemesProvider, useTheme } from "next-themes"
import { Theme } from "@astryxdesign/core/theme"
import { LinkProvider } from "@astryxdesign/core/Link"
import { ToastViewport, useToast } from "@astryxdesign/core/Toast"
import { themes, defaultThemeSlug } from "../astryx-themes"
import { registerToaster } from "@/lib/notify"

/** Next.js router link for every Astryx Link, NavItem and link-styled Button. */
const RouterLink = React.forwardRef<HTMLAnchorElement, React.ComponentProps<"a"> & { href?: string; to?: string }>(
  function RouterLink({ href, to, ...rest }, ref) {
    const target = href ?? to ?? "#"
    const external = /^(https?:|mailto:|tel:|blob:|data:)/.test(target) || rest.target === "_blank" || "download" in rest
    if (external) return <a ref={ref} href={target} {...rest} />
    return <NextLink ref={ref} href={target} {...rest} />
  },
)

function ToastBridge() {
  const show = useToast()
  React.useEffect(() => {
    registerToaster(show)
    return () => registerToaster(null)
  }, [show])
  return null
}

/** Astryx Theme driven by the saved light/dark/system choice (persisted by next-themes). */
function AstryxTheme({ children }: { children: React.ReactNode }) {
  const { resolvedTheme } = useTheme()
  const [mounted, setMounted] = React.useState(false)
  React.useEffect(() => setMounted(true), [])
  // Always pass the resolved mode once mounted, so <html data-theme> is explicit and
  // "System" still follows the device because next-themes tracks the OS setting.
  const mode: "light" | "dark" | "system" =
    !mounted || !resolvedTheme ? "system" : resolvedTheme === "dark" ? "dark" : "light"
  return (
    <Theme theme={themes[defaultThemeSlug]} mode={mode}>
      {children}
    </Theme>
  )
}

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <NextThemesProvider attribute="data-theme" defaultTheme="system" enableSystem disableTransitionOnChange>
      <AstryxTheme>
        <LinkProvider component={RouterLink}>
          <ToastViewport position="bottomEnd">
            <ToastBridge />
            {children}
          </ToastViewport>
        </LinkProvider>
      </AstryxTheme>
    </NextThemesProvider>
  )
}
