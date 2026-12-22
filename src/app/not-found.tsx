import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-[70vh] w-full max-w-md flex-col justify-center gap-4 px-6 py-16">
      <h1 className="text-3xl text-ink">Page not found</h1>
      <p className="text-muted">That address does not exist, or you may not open it.</p>
      <Link href="/" className="inline-flex h-11 w-fit items-center bg-action px-4 text-[15px] font-medium text-on-action hover:bg-action-hover" style={{ borderRadius: "var(--radius-control)" }}>Go home</Link>
    </main>
  );
}
