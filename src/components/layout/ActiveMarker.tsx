"use client";
// The sidebar's selected-row highlight. It is one element that glides to whichever item is
// active, so changing tabs slides the highlight instead of swapping it. Sits behind the links.
import { useLayoutEffect, useRef, useState } from "react";

export function ActiveMarker({ watch }: { watch: string }) {
  const marker = useRef<HTMLSpanElement>(null);
  const [pos, setPos] = useState<{ y: number; h: number } | null>(null);
  const [armed, setArmed] = useState(false);

  useLayoutEffect(() => {
    const host = marker.current?.parentElement;
    if (!host) return;
    const measure = () => {
      const active = host.querySelector<HTMLElement>('[data-active="true"]');
      if (!active) { setPos(null); delete host.dataset.marker; return; }
      const a = active.getBoundingClientRect();
      const h = host.getBoundingClientRect();
      if (!a.height) return; // hidden (closed drawer): measure again when it appears
      setPos({ y: a.top - h.top + host.scrollTop, h: a.height });
      host.dataset.marker = "ready"; // from now on the sliding bar draws the highlight, not the row itself
    };
    measure();
    const frame = requestAnimationFrame(() => setArmed(true)); // no slide on first paint
    const observer = new ResizeObserver(measure);
    observer.observe(host);
    return () => { cancelAnimationFrame(frame); observer.disconnect(); };
  }, [watch]);

  return (
    <span ref={marker} aria-hidden
      className={`pointer-events-none absolute inset-x-0 top-0 bg-brand-strong shadow-[inset_3px_0_0_var(--color-brand)] will-change-transform motion-reduce:transition-none ${armed ? "transition-[transform,height,opacity] duration-[380ms] ease-[cubic-bezier(0.22,1,0.36,1)]" : ""}`}
      style={{ height: pos?.h ?? 36, opacity: pos ? 1 : 0, transform: `translate3d(0, ${pos?.y ?? 0}px, 0)` }} />
  );
}
