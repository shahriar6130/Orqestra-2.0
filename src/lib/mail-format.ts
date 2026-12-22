// Pure helpers for internal messaging: limits, previews and day labels.
export const BODY_MAX = 5_000;
export const RECIPIENTS_MAX = 100;
export const PER_MINUTE = 20;

export const preview = (body: string, max = 90): string => {
  const one = body.replace(/\s+/g, " ").trim();
  return one.length > max ? `${one.slice(0, max - 1)}…` : one;
};

/** "Today", "Yesterday" or a date, in the company time zone. */
export function dayLabel(iso: string, now: Date, timeZone = "Asia/Dhaka"): string {
  const key = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
  const day = key(new Date(iso));
  if (day === key(now)) return "Today";
  if (day === key(new Date(now.getTime() - 86_400_000))) return "Yesterday";
  return new Intl.DateTimeFormat("en-GB", { timeZone, day: "numeric", month: "short", year: "numeric" }).format(new Date(iso));
}

/** The time for today's mail, the day for older mail: the usual mail-list label. */
export function listStamp(iso: string, now: Date, timeZone = "Asia/Dhaka"): string {
  return dayLabel(iso, now, timeZone) === "Today"
    ? new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso))
    : dayLabel(iso, now, timeZone);
}
