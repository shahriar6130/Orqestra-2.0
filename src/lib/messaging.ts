// Issue #49: pure helpers for direct messages.
export const MESSAGE_MAX = 2000;
export const PER_MINUTE = 30;

/** One conversation per pair of people, whoever starts it. */
export const pairKey = (a: string, b: string): string => [a, b].sort().join(":");

export function cleanMessage(raw: unknown): { ok: true; body: string } | { ok: false; error: string } {
  const body = typeof raw === "string" ? raw.replace(/\r\n/g, "\n").trim() : "";
  if (!body) return { ok: false, error: "Write a message first." };
  if (body.length > MESSAGE_MAX) return { ok: false, error: `Keep a message under ${MESSAGE_MAX} characters.` };
  return { ok: true, body };
}

export const preview = (body: string, max = 70): string => {
  const one = body.replace(/\s+/g, " ").trim();
  return one.length > max ? `${one.slice(0, max - 1)}…` : one;
};

/** "Today", "Yesterday" or a date, for the dividers between days in a thread. */
export function dayLabel(iso: string, now: Date, timeZone = "Asia/Dhaka"): string {
  const key = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
  const day = key(new Date(iso));
  if (day === key(now)) return "Today";
  if (day === key(new Date(now.getTime() - 86_400_000))) return "Yesterday";
  return new Intl.DateTimeFormat("en-GB", { timeZone, day: "numeric", month: "short", year: "numeric" }).format(new Date(iso));
}
