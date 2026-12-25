// Where outgoing email goes. Three cases:
//   Demo (DEMO_SITE=1)  nothing leaves the server. Every message is kept in the outbox, and the Super Admin reads it in
//                       Settings → Email, with its links and codes ready to click.
//   Brevo               a transactional email API (https://developers.brevo.com). Key from BREVO_API_KEY or Settings.
//   Outbox (default)    nothing is emailed; messages that carry a sign-in link are kept on this computer instead.
// There is no SMTP anywhere: a hosted service is simpler to run and works on serverless hosts. Another provider can be
// added next to "brevo" in activeTransport() and mail.ts.
// Settings live in the storage folder (mode 0600) because they can hold an API key.
import { z } from "zod";
import { demoSite } from "@/lib/demo-site";
import { delBlob, getBlob, listBlobs, putBlob, readSetting, writeSetting } from "@/server/blobstore";

export const NO_EMAIL_SERVICE = "No email service is set up.";

const NAME = ".mail-settings.json";

export const MailSettingsSchema = z.object({
  mode: z.enum(["outbox", "brevo"]).default("outbox"),
  from: z.string().trim().max(200).optional(),
  brevo: z.object({ apiKey: z.string().trim().min(10, "Paste the API key from Brevo.").max(500) }).optional(),
});
export type MailSettings = z.infer<typeof MailSettingsSchema>;

export function readMailSettings(): MailSettings {
  try {
    // A file saved by an older version (mode "smtp") no longer parses and falls back to the outbox.
    const parsed = MailSettingsSchema.safeParse(JSON.parse(readSetting(NAME) ?? "null"));
    if (parsed.success) return parsed.data.mode === "brevo" && !parsed.data.brevo ? { ...parsed.data, mode: "outbox" } : parsed.data;
  } catch { /* none saved yet */ }
  return { mode: "outbox" };
}

export async function saveMailSettings(next: MailSettings): Promise<void> {
  await writeSetting(NAME, JSON.stringify(MailSettingsSchema.parse(next)));
}

/** The settings with the key removed: safe to send to the browser. */
export function publicMailSettings(s: MailSettings = readMailSettings()) {
  return { mode: s.mode, from: s.from ?? "", hasKey: Boolean(s.brevo?.apiKey) };
}

export type Transport = { kind: "demo" } | { kind: "brevo"; apiKey: string } | { kind: "outbox" };

/** BREVO_API_KEY in the environment wins, so hosted installs need no settings. The demo never sends anything. */
export function activeTransport(env: Record<string, string | undefined> = process.env): Transport {
  if (demoSite(env)) return { kind: "demo" };
  if (env.BREVO_API_KEY?.trim()) return { kind: "brevo", apiKey: env.BREVO_API_KEY.trim() };
  const s = readMailSettings();
  if (s.mode === "brevo" && s.brevo) return { kind: "brevo", apiKey: s.brevo.apiKey };
  return { kind: "outbox" };
}

export const fromAddress = (env: Record<string, string | undefined> = process.env) => env.MAIL_FROM?.trim() || readMailSettings().from || "Orqestra <no-reply@orqestra.local>";

/** "Name <a@b.c>" or "a@b.c" into the two parts an email API wants. Null when there is no usable address. */
export function parseSender(value: string): { name?: string; email: string } | null {
  const m = /^\s*(?:"?([^"<]*?)"?\s*)?<([^<>\s]+@[^<>\s]+\.[^<>\s]+)>\s*$/.exec(value) ?? /^\s*()([^<>\s]+@[^<>\s]+\.[^<>\s]+)\s*$/.exec(value);
  if (!m) return null;
  return { ...(m[1]?.trim() ? { name: m[1].trim() } : {}), email: m[2] };
}

// ---------- local outbox ----------

export type OutboxMessage = { id: string; to: string; subject: string; text: string; at: string };

export async function writeOutbox(to: string, subject: string, text: string): Promise<string> {
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  await putBlob(`outbox/${id}.json`, Buffer.from(JSON.stringify({ to, subject, text, at: new Date().toISOString() })), { private: true });
  return id;
}

export async function listOutbox(limit = 20): Promise<OutboxMessage[]> {
  try {
    const keys = (await listBlobs("outbox")).map((b) => b.key).filter((k) => k.endsWith(".json")).sort().reverse().slice(0, limit);
    return (await Promise.all(keys.map(async (k) => {
      try { return { id: k.slice("outbox/".length, -5), ...JSON.parse(Buffer.from(await getBlob(k)).toString("utf8")) } as OutboxMessage; } catch { return null; }
    }))).filter((m): m is OutboxMessage => m !== null);
  } catch { return []; }
}

export const deleteOutboxMessage = (id: string) => delBlob(`outbox/${id}.json`);
