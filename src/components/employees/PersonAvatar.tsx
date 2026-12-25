"use client";
// Issue #18: a small picture for each person in lists. Shows the photo when one is given,
// otherwise the person's initials on a tint picked from their name, so each person keeps the same colour.

import { useDemoAvatars } from "@/components/DemoAvatars";
import { demoAvatarUrl } from "@/lib/demo-avatars";

const TINTS = ["#D7EEF3", "#E3E8F6", "#E6F2E1", "#F6E9DA", "#EFE2F1", "#F3E3E3"];

export function initials(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => Array.from(part)[0]?.toUpperCase()).join("");
}

export function tintFor(name: string): string {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.codePointAt(0)!) >>> 0;
  return TINTS[h % TINTS.length];
}

export function PersonAvatar({ name, src: given, size = 36 }: { name: string; src?: string | null; size?: number }) {
  const demo = useDemoAvatars();
  const src = given ?? (demo ? demoAvatarUrl(name) : null);
  const style = { width: size, height: size };
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt="" width={size} height={size} style={style} className="shrink-0 rounded-full border border-line object-cover" />;
  }
  return (
    <span aria-hidden style={{ ...style, background: tintFor(name), fontSize: Math.round(size * 0.36) }}
      className="grid shrink-0 place-items-center rounded-full font-semibold text-ink">
      {initials(name)}
    </span>
  );
}
