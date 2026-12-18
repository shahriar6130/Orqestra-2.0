// Pure rules for internal mail: what a valid message looks like, reply subjects and quoting.
export const SUBJECT_MAX = 200;
export const BODY_MAX = 10_000;
export const RECIPIENTS_MAX = 50;
export const PER_MINUTE = 20;

export type Compose = { to: string[]; cc: string[]; subject: string; body: string };

const ids = (v: unknown): string[] => (Array.isArray(v) ? v : []).filter((x): x is string => typeof x === "string" && x.trim() !== "").map((x) => x.trim());

export function cleanCompose(input: { to: unknown; cc: unknown; subject: unknown; body: unknown }, selfId: string): { ok: true; value: Compose } | { ok: false; error: string } {
  const to = [...new Set(ids(input.to))].filter((id) => id !== selfId);
  const cc = [...new Set(ids(input.cc))].filter((id) => id !== selfId && !to.includes(id));
  if (to.length === 0) return { ok: false, error: "Add at least one person in To." };
  if (to.length + cc.length > RECIPIENTS_MAX) return { ok: false, error: `Send to at most ${RECIPIENTS_MAX} people at once.` };
  const subject = (typeof input.subject === "string" ? input.subject.replace(/\s+/g, " ").trim() : "") || "(no subject)";
  if (subject.length > SUBJECT_MAX) return { ok: false, error: `Keep the subject under ${SUBJECT_MAX} characters.` };
  const body = typeof input.body === "string" ? input.body.replace(/\r\n/g, "\n").trim() : "";
  if (!body) return { ok: false, error: "Write the message first." };
  if (body.length > BODY_MAX) return { ok: false, error: `Keep the message under ${BODY_MAX.toLocaleString("en-US")} characters.` };
  return { ok: true, value: { to, cc, subject, body } };
}

/** "Re: Budget", never "Re: Re: Budget". */
export const replySubject = (subject: string): string => (/^re:\s/i.test(subject) ? subject : `Re: ${subject}`);

/** The earlier message, quoted below a reply. */
export function quoteBody(author: string, whenLabel: string, body: string): string {
  return `\n\nOn ${whenLabel}, ${author} wrote:\n${body.split("\n").map((l) => `> ${l}`).join("\n")}`;
}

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
