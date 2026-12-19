// Outgoing email (invites and password resets). Owner: Person A.
// Transport: SMTP_URL in the environment, else the SMTP server saved in Settings, else nothing is
// emailed. Messages that carry sign-in links can also be kept in a local outbox (issues #54, #32),
// so a computer or LAN without a mail server can still pass them on.
import nodemailer from "nodemailer";
import { primeSettings } from "@/server/blobstore";
import { activeTransport, fromAddress, NO_MAIL_SERVER, writeOutbox } from "./mail-settings";

export type MailResult = { sent: boolean; reason?: string; stored?: boolean };
export { NO_MAIL_SERVER };

const transporter = () => {
  const t = activeTransport();
  return t.kind === "smtp" ? nodemailer.createTransport(t.options as never, { connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 15000 } as never) : null;
};

export async function sendMail(to: string, subject: string, text: string, opts: { outbox?: boolean } = {}): Promise<MailResult> {
  await primeSettings();
  const transport = transporter();
  if (!transport) {
    const stored = opts.outbox ? Boolean(await writeOutboxSafely(to, subject, text)) : false;
    return { sent: false, reason: NO_MAIL_SERVER, ...(stored ? { stored } : {}) };
  }
  try {
    await transport.sendMail({ from: fromAddress(), to, subject, text });
    return { sent: true };
  } catch {
    return { sent: false, reason: "The mail server did not accept the message." };
  }
}

async function writeOutboxSafely(to: string, subject: string, text: string): Promise<string | null> {
  try { return await writeOutbox(to, subject, text); } catch { return null; }
}

/** Checks the active transport: an SMTP login, or that the local outbox can be written. */
export async function checkMailServer(): Promise<{ ok: boolean; detail: string }> {
  await primeSettings();
  const transport = transporter();
  if (!transport) {
    try { await writeOutbox("check@orqestra.local", "Outbox check", "The local outbox is writable."); return { ok: true, detail: "Local outbox is working. Messages are saved on this computer, not emailed." }; }
    catch { return { ok: false, detail: "The local outbox could not be written. Check the storage folder permissions." }; }
  }
  try { await transport.verify(); return { ok: true, detail: "Connected to the mail server and it accepted the login." }; }
  catch (error) {
    const e = error as { code?: string; message?: string };
    const code = /ECONNREFUSED|ENOTFOUND/.exec(e.message ?? "")?.[0] ?? e.code;
    const hint = code === "EAUTH" ? "The user name or password was rejected." : code === "ECONNREFUSED" ? "Nothing is listening on that host and port." : code === "ETIMEDOUT" || code === "ESOCKET" ? "The server did not answer in time (check host, port and the secure setting)." : code === "ENOTFOUND" ? "That host name was not found." : "The connection failed.";
    return { ok: false, detail: hint };
  }
}
