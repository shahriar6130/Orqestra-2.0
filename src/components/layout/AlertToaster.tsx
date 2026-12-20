"use client";
// Issue #37: every error alert in the app also slides in from the bottom right corner.
// Server and client components keep rendering their own role="alert" text (screen readers
// and no-JS keep working); this watches the page for new ones and mirrors them as toasts.
import { AlertCircle, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

type Toast = { id: number; text: string };
const LIFETIME_MS = 9000;
const MAX_VISIBLE = 3;

const isError = (el: Element) =>
  el.getAttribute("role") === "alert" && !el.closest("[data-toast-host], [data-no-toast]") &&
  (el.matches('[class*="danger"]') || !!el.querySelector('[class*="danger"]'));

export function AlertToaster() {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const seen = useRef(new WeakMap<Element, string>());
  const next = useRef(1);

  const dismiss = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);

  useEffect(() => {
    const scan = (root: ParentNode) => {
      const found = root instanceof Element && isError(root) ? [root] : [];
      root.querySelectorAll?.('[role="alert"]').forEach((el) => isError(el) && found.push(el));
      for (const el of found) {
        const text = (el.textContent ?? "").replace(/\s+/g, " ").trim();
        if (!text || seen.current.get(el) === text) continue;
        seen.current.set(el, text);
        const id = next.current++;
        setToasts((t) => [...t.filter((x) => x.text !== text), { id, text }].slice(-MAX_VISIBLE));
        window.setTimeout(() => dismiss(id), LIFETIME_MS);
      }
    };
    scan(document);
    const observer = new MutationObserver((records) => {
      for (const r of records) {
        if (r.type === "characterData") { const p = r.target.parentElement?.closest('[role="alert"]'); if (p) scan(p.parentElement ?? document); }
        else r.addedNodes.forEach((n) => n.nodeType === 1 && scan(n as Element));
        if (r.type === "childList" && r.target instanceof Element) { const a = r.target.closest('[role="alert"]'); if (a) scan(a.parentElement ?? document); }
      }
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    return () => observer.disconnect();
  }, [dismiss]);

  return (
    <div data-toast-host role="region" aria-label="Notifications" className="pointer-events-none fixed bottom-5 right-5 z-[100] flex w-[min(380px,calc(100vw-2.5rem))] flex-col gap-3">
      {toasts.map((t) => (
        <div key={t.id} role="status" className="toast-in pointer-events-auto flex items-start gap-3 rounded-card border border-danger bg-surface p-4 text-sm text-ink shadow-lg">
          <AlertCircle size={20} aria-hidden className="mt-0.5 shrink-0 text-danger" />
          <p className="min-w-0 flex-1 break-words font-medium leading-5">{t.text}</p>
          <button type="button" onClick={() => dismiss(t.id)} aria-label="Dismiss message" className="-m-1 grid size-8 shrink-0 place-items-center rounded-control text-muted hover:bg-chip">
            <X size={16} aria-hidden />
          </button>
        </div>
      ))}
    </div>
  );
}
