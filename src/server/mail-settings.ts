// Issues #54 and #32: the mail server is configured from Settings, not only from .env.
// Settings live in the storage folder (mode 0600) because they can hold an SMTP password.
// Without an SMTP server, mail goes to a local outbox on the computer that runs Orqestra,
// so password resets and invitations still work on a LAN or a single machine.
import { mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";

export const NO_MAIL_SERVER = "No mail server is configured.";

const storageRoot = () => process.env.STORAGE_DIR ?? path.join(/* turbopackIgnore: true */ process.cwd(), "storage");
const settingsFile = () => path.join(/* turbopackIgnore: true */ storageRoot(), ".mail-settings.json");
const outboxDir = () => path.join(/* turbopackIgnore: true */ storageRoot(), "outbox");

const HOST = /^[a-zA-Z0-9]([a-zA-Z0-9.-]{0,251}[a-zA-Z0-9])?$/;

export const MailSettingsSchema = z.object({
  mode: z.enum(["outbox", "smtp"]).default("outbox"),
  from: z.string().trim().max(200).optional(),
  smtp: z.object({
    host: z.string().trim().regex(HOST, "Enter the mail server's host name or IP address."),
    port: z.number().int().min(1).max(65535),
    secure: z.boolean(),
    user: z.string().max(200).optional(),
    pass: z.string().max(500).optional(),
  }).optional(),
});
export type MailSettings = z.infer<typeof MailSettingsSchema>;

export function readMailSettings(): MailSettings {
  try {
    const parsed = MailSettingsSchema.safeParse(JSON.parse(readFileSync(settingsFile(), "utf8")));
    if (parsed.success) return parsed.data.mode === "smtp" && !parsed.data.smtp ? { ...parsed.data, mode: "outbox" } : parsed.data;
  } catch { /* none saved yet */ }
  return { mode: "outbox" };
}

export function saveMailSettings(next: MailSettings): void {
  const value = MailSettingsSchema.parse(next);
  const file = settingsFile();
  mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  writeFileSync(`${file}.pending`, JSON.stringify(value), { mode: 0o600 });
  renameSync(`${file}.pending`, file);
}

/** The settings with the password removed: safe to send to the browser. */
export function publicMailSettings(s: MailSettings = readMailSettings()) {
  return { mode: s.mode, from: s.from ?? "", smtp: s.smtp ? { host: s.smtp.host, port: s.smtp.port, secure: s.smtp.secure, user: s.smtp.user ?? "", hasPassword: Boolean(s.smtp.pass) } : null };
}

/** SMTP_URL in the environment still wins, so hosted installs keep working unchanged. */
export type Transport = { kind: "smtp"; options: string | { host: string; port: number; secure: boolean; auth?: { user: string; pass: string } } } | { kind: "outbox" };

export function activeTransport(env: Record<string, string | undefined> = process.env): Transport {
  if (env.SMTP_URL) return { kind: "smtp", options: env.SMTP_URL };
  const s = readMailSettings();
  if (s.mode === "smtp" && s.smtp) {
    const { host, port, secure, user, pass } = s.smtp;
    return { kind: "smtp", options: { host, port, secure, ...(user ? { auth: { user, pass: pass ?? "" } } : {}) } };
  }
  return { kind: "outbox" };
}

export const fromAddress = (env: Record<string, string | undefined> = process.env) => env.MAIL_FROM ?? readMailSettings().from ?? "Orqestra <no-reply@orqestra.local>";

// ---------- local outbox ----------

export type OutboxMessage = { id: string; to: string; subject: string; text: string; at: string };

export function writeOutbox(to: string, subject: string, text: string): string {
  const dir = outboxDir();
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  writeFileSync(path.join(dir, `${id}.json`), JSON.stringify({ to, subject, text, at: new Date().toISOString() }), { mode: 0o600 });
  return id;
}

export function listOutbox(limit = 20): OutboxMessage[] {
  try {
    return readdirSync(outboxDir()).filter((f) => f.endsWith(".json")).sort().reverse().slice(0, limit).flatMap((f) => {
      try { return [{ id: f.slice(0, -5), ...JSON.parse(readFileSync(path.join(outboxDir(), f), "utf8")) } as OutboxMessage]; }
      catch { return []; }
    });
  } catch { return []; }
}
