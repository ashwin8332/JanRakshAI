/**
 * Backend wiring
 * --------------
 * The browser always calls same-origin `/api/*` and Next.js proxies those
 * requests to the FastAPI backend at BACKEND_URL. This avoids CORS entirely
 * and keeps the backend URL a server-side setting.
 *
 *   local dev : BACKEND_URL defaults to http://localhost:8000
 *   Vercel    : set BACKEND_URL to the backend deployment, e.g.
 *               https://janrakshai-api.vercel.app
 *
 * (Alternatively set NEXT_PUBLIC_API_URL to make the browser call the backend
 * directly – then configure CORS_ORIGINS on the backend.)
 */
const BACKEND_URL = (
  process.env.BACKEND_URL ||
  (process.env.VERCEL ? "" : "http://localhost:8000")
).replace(/\/+$/, "")

if (process.env.VERCEL && !BACKEND_URL && !process.env.NEXT_PUBLIC_API_URL) {
  console.warn(
    "[janrakshai] BACKEND_URL is not set – /api/* requests will return 404. " +
      "Set BACKEND_URL to your backend deployment URL in the Vercel project settings.",
  )
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  images: {
    unoptimized: true,
  },
  async rewrites() {
    if (!BACKEND_URL) return []
    return [{ source: "/api/:path*", destination: `${BACKEND_URL}/api/:path*` }]
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          // Allowed for this origin only (body-cam / patrol-tracking features), never for embeds
          { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=(self)" },
        ],
      },
    ]
  },
}

export default nextConfig
