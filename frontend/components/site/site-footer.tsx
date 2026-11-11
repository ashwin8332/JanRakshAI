import Link from "next/link"
import { Mail, MapPin, Phone, ShieldAlert } from "lucide-react"

const COLUMNS = [
  {
    title: "Platform",
    links: [
      { href: "/#features", label: "Features" },
      { href: "/#how-it-works", label: "How it works" },
      { href: "/login", label: "Sign in" },
      { href: "/request", label: "Request access" },
    ],
  },
  {
    title: "Organisation",
    links: [
      { href: "/about", label: "About us" },
      { href: "/events", label: "Events" },
      { href: "/contact", label: "Contact" },
    ],
  },
]

export default function SiteFooter() {
  return (
    <footer className="border-t border-border bg-muted/40">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-[1.4fr_1fr_1fr_1.2fr]">
          <div>
            <Link href="/" className="flex items-center gap-3">
              <span className="h-10 w-10 overflow-hidden rounded-full ring-2 ring-orange-400/60">
                <img src="/logo.svg" alt="" className="h-full w-full object-cover" />
              </span>
              <span className="text-lg font-bold text-foreground">
                JanRaksh<span className="text-orange-500">AI</span>
              </span>
            </Link>
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-muted-foreground">
              AI-powered crime prediction, patrol planning and public-safety intelligence for Indian cities.
            </p>
          </div>

          {COLUMNS.map((col) => (
            <div key={col.title}>
              <p className="text-sm font-semibold text-foreground">{col.title}</p>
              <ul className="mt-4 space-y-2.5">
                {col.links.map((l) => (
                  <li key={l.href}>
                    <Link href={l.href} className="text-sm text-muted-foreground transition-colors hover:text-primary">
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}

          <div>
            <p className="text-sm font-semibold text-foreground">Get in touch</p>
            <ul className="mt-4 space-y-2.5 text-sm text-muted-foreground">
              <li className="flex items-center gap-2"><Mail className="h-4 w-4 shrink-0" /> contact@janrakshai.in</li>
              <li className="flex items-center gap-2"><Phone className="h-4 w-4 shrink-0" /> +91 22 2222 3333</li>
              <li className="flex items-center gap-2"><MapPin className="h-4 w-4 shrink-0" /> Mumbai, Maharashtra</li>
            </ul>
            <a
              href="tel:112"
              className="mt-4 inline-flex items-center gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm font-medium text-red-600 transition-colors hover:bg-red-500/15 dark:text-red-400"
            >
              <ShieldAlert className="h-4 w-4" /> Emergency? Call 112
            </a>
          </div>
        </div>

        <div className="mt-10 flex flex-col gap-2 border-t border-border pt-6 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p>&copy; {new Date().getFullYear()} JanRakshAI. All rights reserved.</p>
          <p>Built for safer cities across India.</p>
        </div>
      </div>
    </footer>
  )
}
