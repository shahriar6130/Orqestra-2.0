"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useTransition } from "react";

/**
 * Keeps server data fresh without hammering it: one timer, paused while the tab is hidden,
 * never overlapping an earlier refresh, at most one refresh every `min` ms, and an
 * immediate catch-up when the tab becomes visible again.
 */
export function AutoRefresh({ every = 15000, min = 5000 }: { every?: number; min?: number }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const busy = useRef(false);
  const lastRun = useRef(0);
  useEffect(() => { busy.current = pending; }, [pending]);
  useEffect(() => {
    const run = () => {
      if (document.visibilityState !== "visible" || busy.current) return;
      const now = Date.now();
      if (now - lastRun.current < min) return;
      lastRun.current = now;
      start(() => router.refresh());
    };
    const timer = window.setInterval(run, every);
    document.addEventListener("visibilitychange", run);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", run); };
  }, [router, every, min]);
  return null;
}
