"use client";
// Every button swaps its colours on hover: the background becomes the text colour and the text
// becomes the background. It reads the real colours at hover time, so it works for any button
// without per-component styling. Plain text links and the sidebar's page links are left alone.
import { useEffect } from "react";

const TARGET = 'button, [role="button"], summary, a[class*="bg-action"], a[class*="bg-danger"], a[class*="border"][class*="h-1"], a[class*="border"][class*="h-9"]';

export function HoverSwap() {
  useEffect(() => {
    const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
    if (!ctx) return;
    const rgba = (value: string): [number, number, number, number] => {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = "#000"; // reset so an unparsable value cannot reuse the last colour
      ctx.fillStyle = value;
      ctx.fillRect(0, 0, 1, 1);
      const d = ctx.getImageData(0, 0, 1, 1).data;
      return [d[0], d[1], d[2], d[3] / 255];
    };
    const css = ([r, g, b]: number[]) => `rgb(${r}, ${g}, ${b})`;

    const over = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      const el = (event.target as Element | null)?.closest<HTMLElement>(TARGET);
      if (!el || el.dataset.swap || (el as HTMLButtonElement).disabled || el.getAttribute("aria-disabled") === "true" || el.closest("[data-no-swap], .office-entry")) return;
      const style = getComputedStyle(el);
      const bg = rgba(style.backgroundColor);
      const fg = rgba(style.color);
      // Text-only buttons (no fill, no border) are links in disguise; filling them looks wrong.
      if (bg[3] <= 0.05 && !parseFloat(style.borderTopWidth) && !parseFloat(style.borderBottomWidth) && !parseFloat(style.borderLeftWidth)) return;
      // A transparent button fills with its text colour and shows white text.
      const nextBg = css(fg);
      const nextFg = bg[3] > 0.05 ? css(bg) : "rgb(255, 255, 255)";
      if (nextBg === nextFg) return;
      el.style.setProperty("--swap-bg", nextBg);
      el.style.setProperty("--swap-fg", nextFg);
      el.dataset.swap = "1";
    };
    const out = (event: PointerEvent) => {
      const el = (event.target as Element | null)?.closest<HTMLElement>("[data-swap]");
      if (!el || (event.relatedTarget instanceof Node && el.contains(event.relatedTarget))) return;
      delete el.dataset.swap;
      el.style.removeProperty("--swap-bg");
      el.style.removeProperty("--swap-fg");
    };
    document.addEventListener("pointerover", over);
    document.addEventListener("pointerout", out);
    return () => { document.removeEventListener("pointerover", over); document.removeEventListener("pointerout", out); };
  }, []);
  return null;
}
