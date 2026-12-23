"use client";
// The bell at the top right: how many things are new, and the latest few. Looks again every minute and when opened.
import { Bell } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

type Item = { id: string; kind: string; title: string; body: string | null; href: string; read: boolean; at: string };
const ago = (iso: string) => {
  const s = Math.max(1, Math.round((Date.now() - Date.parse(iso)) / 1000));
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} d ago`;
};

export function NotificationBell() {
  const [items, setItems] = useState<Item[]>([]);
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/notifications", { cache: "no-store" });
      if (!r.ok) return;
      const d = (await r.json()) as { items: Item[]; unread: number };
      setItems(d.items); setUnread(d.unread);
    } catch { /* offline: keep what is shown */ }
  }, []);

  useEffect(() => {
    const first = window.setTimeout(() => void load(), 0);
    const t = window.setInterval(() => { if (document.visibilityState === "visible") void load(); }, 60_000);
    return () => { window.clearTimeout(first); window.clearInterval(t); };
  }, [load]);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", away); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", esc); };
  }, [open]);

  const read = (id?: string) => { void fetch("/api/notifications", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(id ? { id } : {}) }).then(load); };

  return (
    <div ref={box} className="fixed right-4 top-3 z-40 md:right-8">
      <button type="button" onClick={() => { setOpen((o) => !o); void load(); }} aria-label={unread ? `Notifications, ${unread} new` : "Notifications"} aria-expanded={open}
        className="relative grid size-10 place-items-center rounded-control border border-line bg-surface text-ink shadow-sm hover:bg-tint">
        <Bell size={18} aria-hidden />
        {unread ? <span className="absolute -right-1 -top-1 grid min-w-5 place-items-center rounded-full bg-danger px-1 text-[11px] font-semibold leading-5 text-white">{unread > 9 ? "9+" : unread}</span> : null}
      </button>
      {open ? (
        <div role="dialog" aria-label="Notifications" className="absolute right-0 mt-2 w-[min(380px,calc(100vw-2rem))] overflow-hidden rounded-card border border-line bg-surface shadow-lg">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <strong className="text-[15px] text-ink">Notifications</strong>
            {unread ? <button type="button" onClick={() => read()} className="rounded-control px-2 py-1 text-[13px] text-brand-strong hover:bg-tint">Mark all as read</button> : null}
          </div>
          <ul className="max-h-[420px] overflow-y-auto">
            {items.length ? items.map((n) => (
              <li key={n.id} className="border-b border-line last:border-0">
                <Link href={n.href} onClick={() => { setOpen(false); if (!n.read) read(n.id); }} className={`block px-4 py-3 hover:bg-tint ${n.read ? "" : "bg-tint/60"}`}>
                  <span className="flex items-start gap-2">
                    {!n.read ? <span aria-hidden className="mt-1.5 size-2 shrink-0 rounded-full bg-brand" /> : <span aria-hidden className="mt-1.5 size-2 shrink-0" />}
                    <span className="min-w-0"><span className="block text-[14px] text-ink">{n.title}</span>{n.body ? <span className="block truncate text-[13px] text-muted">{n.body}</span> : null}<span className="block text-[12px] text-muted">{ago(n.at)}</span></span>
                  </span>
                </Link>
              </li>
            )) : <li className="px-4 py-8 text-center text-[14px] text-muted">Nothing yet. Leave decisions, tasks, interviews and payslips will show up here.</li>}
          </ul>
          <Link href="/notifications" onClick={() => setOpen(false)} className="block border-t border-line px-4 py-3 text-center text-[14px] text-brand-strong hover:bg-tint">See everything</Link>
        </div>
      ) : null}
    </div>
  );
}
