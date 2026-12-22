"use client";
// The interview's living circle: a ring of drifting dust. It stays calm when idle, swirls while the interviewer thinks,
// and bends and scatters with the voice, the interviewer's while it speaks and the candidate's while they talk.
// The state and level are read from the canvas's own data attributes on every frame, so a React re-render never restarts it.
import { useEffect, useRef } from "react";
import { dustColor, dustRadius, dustTarget, type DustState } from "@/lib/dust";

const GRAINS = 2400;
const PALETTE = 64;

/** A small seeded generator, so the dust looks the same every visit. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export function DustCircle({ state, level, className }: { state: DustState; level: number | null; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const rand = rng(20261223);
    const angle = new Float32Array(GRAINS), rho = new Float32Array(GRAINS), phase = new Float32Array(GRAINS);
    const loose = new Float32Array(GRAINS), size = new Float32Array(GRAINS), alpha = new Float32Array(GRAINS), tone = new Uint8Array(GRAINS);
    for (let i = 0; i < GRAINS; i++) {
      const kind = rand();
      angle[i] = rand() * Math.PI * 2;
      // Most grains hug the ring, some form a wider halo, a few haze the inside.
      if (kind < 0.8) { rho[i] = (rand() + rand() + rand() - 1.5) * 0.07; loose[i] = rand() ** 3 * 0.6; alpha[i] = 0.45 + rand() * 0.5; size[i] = 0.7 + rand() * 1.1; }
      else if (kind < 0.94) { rho[i] = (rand() - 0.4) * 0.3; loose[i] = rand() ** 2; alpha[i] = 0.25 + rand() * 0.4; size[i] = 0.6 + rand() * 1.4; }
      else { rho[i] = -0.1 - rand() * 0.55; loose[i] = rand(); alpha[i] = 0.1 + rand() * 0.22; size[i] = 0.5 + rand() * 0.9; }
      phase[i] = rand() * Math.PI * 2;
      tone[i] = Math.floor(((angle[i] / (Math.PI * 2)) % 1) * PALETTE);
    }
    const colours = Array.from({ length: PALETTE }, (_, i) => { const [r, g, b] = dustColor(i / PALETTE); return `rgb(${r} ${g} ${b})`; });

    let width = 0, dpr = 1, count = GRAINS, raf = 0;
    let last = performance.now(), t = 0, amp = 0.014, spin = 0.04, turned = 0;
    const resize = () => {
      const box = canvas.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(1, Math.round(box.width * dpr));
      canvas.width = width; canvas.height = width;
      count = box.width < 420 ? 1500 : GRAINS;
    };
    const frame = (dt: number) => {
      t += dt;
      const live = (canvas.dataset.state as DustState | undefined) ?? "idle";
      const raw = canvas.dataset.level;
      const level = raw === undefined || raw === "" ? null : Number(raw);
      const target = dustTarget(live, level, t);
      amp += (target.amp - amp) * Math.min(1, dt * (target.amp > amp ? 14 : 5)); // quick to react, slow to settle
      spin += (target.spin - spin) * Math.min(1, dt * 3);
      turned += spin * dt;
      const centre = width / 2, ring = width * 0.28, shift = Math.floor(t * 2.5);
      ctx.globalCompositeOperation = "destination-out"; // fade the last frame: this is what leaves dust trails
      ctx.globalAlpha = 1; ctx.fillStyle = "rgba(0,0,0,0.22)"; ctx.fillRect(0, 0, width, width);
      ctx.globalCompositeOperation = "lighter";
      for (let i = 0; i < count; i++) {
        const a = angle[i] + turned * (0.75 + 0.5 * loose[i]);
        const r = ring * dustRadius(a, t, amp, phase[i], loose[i], rho[i]);
        const s = size[i] * dpr;
        ctx.globalAlpha = alpha[i] * (0.72 + 0.28 * Math.sin(phase[i] + t * 2));
        ctx.fillStyle = colours[(tone[i] + shift) % PALETTE];
        ctx.fillRect(centre + Math.cos(a) * r - s / 2, centre + Math.sin(a) * r - s / 2, s, s);
      }
      ctx.globalAlpha = 1;
    };
    const tick = (now: number) => { frame(Math.min(0.05, (now - last) / 1000)); last = now; raf = requestAnimationFrame(tick); };

    resize();
    const watcher = new ResizeObserver(resize);
    watcher.observe(canvas);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { for (let i = 0; i < 12; i++) frame(0.05); } // one still frame
    else raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); watcher.disconnect(); };
  }, []);

  return <canvas ref={ref} aria-hidden data-state={state} data-level={level === null ? "" : level.toFixed(3)} className={className} />;
}
