"use client";
// The last safety net: the page frame itself failed. Plain on purpose, it cannot rely on anything else loading.
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif", margin: 0, minHeight: "100vh", display: "grid", placeItems: "center", background: "#f6f9fe", color: "#14233c" }}>
        <main style={{ maxWidth: 420, padding: 24 }}>
          <h1 style={{ fontSize: 28, margin: "0 0 12px" }}>Something went wrong</h1>
          <p style={{ color: "#52627a", lineHeight: 1.5 }}>The app could not be shown. Nothing was lost. Try again, and if it keeps happening tell your administrator.</p>
          {error.digest ? <p style={{ fontSize: 13, color: "#52627a" }}>Reference: <code>{error.digest}</code></p> : null}
          <button type="button" onClick={reset} style={{ marginTop: 12, height: 44, padding: "0 18px", border: 0, background: "#1d6fd8", color: "#fff", fontSize: 15, cursor: "pointer" }}>Try again</button>
        </main>
      </body>
    </html>
  );
}
