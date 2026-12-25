"use client";
// Shown when a page throws. The message is never shown (it could carry internals); the reference lets support find it in the server log.
import Link from "next/link";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="mx-auto flex min-h-[70vh] w-full max-w-md flex-col justify-center gap-4 px-6 py-16">
      <h1 className="text-3xl text-ink">Something went wrong</h1>
      <p className="text-muted">The page could not be shown. Nothing was lost. Try again, and if it keeps happening tell your administrator.</p>
      {error.digest ? <p className="text-[13px] text-muted">Reference: <code>{error.digest}</code></p> : null}
      <div className="flex gap-3">
        <button type="button" onClick={reset} className="inline-flex h-11 items-center bg-action px-4 text-[15px] font-medium text-on-action hover:bg-action-hover" style={{ borderRadius: "var(--radius-control)" }}>Try again</button>
        <Link href="/" className="inline-flex h-11 items-center border border-line px-4 text-[15px] text-ink hover:bg-tint" style={{ borderRadius: "var(--radius-control)" }}>Go home</Link>
      </div>
    </main>
  );
}
