// Outgoing email (invites, password resets, candidate and interview messages). Owner: Person A.
// See mail-settings.ts for which transport is active: the demo outbox, the Brevo API, or the local outbox.
import { primeSettings } from "@/server/blobstore";
import { activeTransport, fromAddress, NO_EMAIL_SERVICE, parseSender, writeOutbox } from "./mail-settings";

export type MailResult = { sent: boolean; reason?: string; stored?: boolean };
export { NO_EMAIL_SERVICE };

const BREVO = "https://api.brevo.com/v3";
const TIMEOUT_MS = 10_000;

async function writeOutboxSafely(to: string, subject: string, text: string): Promise<string | null> {
  try { return await writeOutbox(to, subject, text); } catch { return null; }
}

/** What went wrong, in words for a person. Never includes the key. */
async function brevoProblem(res: Response): Promise<string> {
  if (res.status === 401 || res.status === 403) return "Brevo rejected the API key. Check it, and that this server's IP address is allowed in Brevo's security settings.";
  if (res.status === 429) return "Brevo is limiting requests. Try again in a minute.";
  let detail = "";
  try { detail = String(((await res.json()) as { message?: unknown }).message ?? "").slice(0, 160); } catch { /* no body */ }
  return res.status === 400 && detail ? `Brevo did not accept the message: ${detail}` : `Brevo could not send the message (error ${res.status}).`;
}

const brevoHeaders = (apiKey: string) => ({ "api-key": apiKey, accept: "application/json", "content-type": "application/json" });

/**
 * Sends one plain-text email. In the demo every message is kept in the outbox (and reported as sent). Without an email
 * service, only messages that carry a sign-in link and say `outbox: true` are kept, so a single computer still works.
 */
export async function sendMail(to: string, subject: string, text: string, opts: { outbox?: boolean } = {}): Promise<MailResult> {
  await primeSettings();
  const transport = activeTransport();
  if (transport.kind === "demo") return { sent: true, stored: Boolean(await writeOutboxSafely(to, subject, text)) };
  if (transport.kind === "outbox") {
    const stored = opts.outbox ? Boolean(await writeOutboxSafely(to, subject, text)) : false;
    return { sent: false, reason: NO_EMAIL_SERVICE, ...(stored ? { stored } : {}) };
  }
  const sender = parseSender(fromAddress());
  if (!sender || sender.email.endsWith(".local")) return { sent: false, reason: "Set a sender address that is verified in Brevo (Settings → Email, or MAIL_FROM)." };
  try {
    const res = await fetch(`${BREVO}/smtp/email`, {
      method: "POST", headers: brevoHeaders(transport.apiKey), signal: AbortSignal.timeout(TIMEOUT_MS),
      body: JSON.stringify({ sender, to: [{ email: to }], subject, textContent: text }),
    });
    return res.ok ? { sent: true } : { sent: false, reason: await brevoProblem(res) };
  } catch {
    return { sent: false, reason: "Could not reach Brevo. Check the server's internet connection." };
  }
}

/** Checks the active transport: Brevo accepts the key, or the local outbox can be written. */
export async function checkEmailService(): Promise<{ ok: boolean; detail: string }> {
  await primeSettings();
  const transport = activeTransport();
  if (transport.kind === "demo") return { ok: true, detail: "Demo: no email is sent. Every message appears in the mailbox below." };
  if (transport.kind === "outbox") {
    try { await writeOutbox("check@orqestra.local", "Outbox check", "The local outbox is writable."); return { ok: true, detail: "Local outbox is working. Messages are saved on this computer, not emailed." }; }
    catch { return { ok: false, detail: "The local outbox could not be written. Check the storage folder permissions." }; }
  }
  try {
    const res = await fetch(`${BREVO}/account`, { headers: brevoHeaders(transport.apiKey), signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok) return { ok: false, detail: await brevoProblem(res) };
    const who = ((await res.json()) as { email?: string }).email;
    return { ok: true, detail: who ? `Brevo accepted the key (account ${who}).` : "Brevo accepted the key." };
  } catch { return { ok: false, detail: "Could not reach Brevo. Check the server's internet connection." }; }
}
