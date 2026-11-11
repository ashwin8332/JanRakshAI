"use client"

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, fontFamily: "system-ui, sans-serif", background: "#0b1020", color: "#e2e8f0" }}>
        <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24, textAlign: "center" }}>
          <div>
            <h1 style={{ fontSize: 24, marginBottom: 8 }}>JanRakshAI ran into a problem</h1>
            <p style={{ color: "#94a3b8", marginBottom: 20 }}>Please reload the page. If this keeps happening, contact your administrator.</p>
            <button
              onClick={reset}
              style={{ background: "#4f6bed", color: "#fff", border: 0, borderRadius: 8, padding: "10px 18px", fontSize: 15, cursor: "pointer" }}
            >
              Reload
            </button>
          </div>
        </main>
      </body>
    </html>
  )
}
