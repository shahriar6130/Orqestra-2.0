// Display helpers for dates and times in the organisation's time zone. Owner: Person A.
// Locale is optional: "en" -> en-GB, "bn" -> bn-BD. Digits stay Western (numberingSystem "latn") in both.
import type { Locale } from "@/lib/i18n";

const TAGS: Record<Locale, string> = { en: "en-GB", bn: "bn-BD" };
const tag = (locale: Locale) => TAGS[locale] ?? TAGS.en;
const DHAKA = "Asia/Dhaka";

export const fmtTime = (iso: string | null, tz = DHAKA, locale: Locale = "en") =>
  iso ? new Intl.DateTimeFormat(tag(locale), { timeZone: tz, hour: "2-digit", minute: "2-digit", hour12: false, numberingSystem: "latn" }).format(new Date(iso)) : "–";

export const fmtDate = (iso: string, tz = DHAKA, locale: Locale = "en") =>
  new Intl.DateTimeFormat(tag(locale), { timeZone: tz, weekday: "short", day: "numeric", month: "short", numberingSystem: "latn" }).format(new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso));

export const fmtDateTime = (iso: string, tz = DHAKA, locale: Locale = "en") =>
  new Intl.DateTimeFormat(tag(locale), { timeZone: tz, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false, numberingSystem: "latn" }).format(new Date(iso));

/** "2026-12" -> "December 2026" / "ডিসেম্বর 2026": month name localised, year in Western digits. */
export const fmtMonth = (ym: string, locale: Locale = "en") =>
  new Intl.DateTimeFormat(tag(locale), { month: "long", year: "numeric", timeZone: "UTC", numberingSystem: "latn" }).format(new Date(`${ym}-15T12:00:00Z`));

/** Today's date as YYYY-MM-DD in the organisation's time zone (Dhaka by default). Between 18:00 and midnight UTC it is already tomorrow there. */
export const todayIn = (tz = DHAKA, now: Date = new Date()): string => new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
