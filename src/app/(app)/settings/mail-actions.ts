"use server";
import { demoLock } from "@/lib/demo-site";
// Issues #54 and #32: Super Admin sets up the mail server from Settings. Saving needs the
// person's password again; the SMTP password is stored server-side and never sent back.
import { revalidatePath } from "next/cache";
import { rolesFor } from "@/lib/roles";
import { confirmPassword } from "@/server/confirm-password";
import { emit } from "@/server/events";
import { Forbidden, requireRole } from "@/server/guard";
import { checkMailServer, sendMail } from "@/server/mail";
import { readMailSettings, saveMailSettings } from "@/server/mail-settings";
import { getSignedInUser } from "@/server/current-user";

export type MailFormState = { error?: string; ok?: string };

export async function saveMailAction(_prev: MailFormState, form: FormData): Promise<MailFormState> {
  { const locked = demoLock(); if (locked) return { error: locked } as never; }
  try {
    const actor = await requireRole(...rolesFor("data.manage"));
    const check = await confirmPassword(form.get("password"));
    if (!check.ok) return { error: check.error };
    const old = readMailSettings();
    const mode = form.get("mode") === "smtp" ? "smtp" : "outbox";
    const from = String(form.get("from") ?? "").trim() || undefined;
    if (mode === "outbox") {
      await saveMailSettings({ mode, from });
    } else {
      const port = Number(form.get("port"));
      const typedPass = String(form.get("smtpPassword") ?? "");
      const user = String(form.get("smtpUser") ?? "").trim() || undefined;
      await saveMailSettings({
        mode, from,
        smtp: { host: String(form.get("host") ?? ""), port, secure: form.get("secure") === "on", user, pass: user ? (typedPass || old.smtp?.pass) : undefined },
      });
    }
    await emit(actor.id, "settings.updated", "Settings", "mail", { mail: mode });
    revalidatePath("/settings");
    return { ok: mode === "smtp" ? "Mail server saved. Use Test connection to check it." : "Local outbox selected. Messages are saved on this computer." };
  } catch (error) {
    if (error instanceof Forbidden) return { error: "Only a Super Admin can change mail settings." };
    if (error instanceof Error && error.name === "ZodError") return { error: "Check the host name and port." };
    throw error;
  }
}

export async function testMailAction(): Promise<MailFormState> {
  { const locked = demoLock(); if (locked) return { error: locked } as never; }
  try { await requireRole(...rolesFor("data.manage")); } catch { return { error: "Only a Super Admin can test mail." }; }
  const r = await checkMailServer();
  return r.ok ? { ok: r.detail } : { error: r.detail };
}

export async function sendTestMailAction(): Promise<MailFormState> {
  { const locked = demoLock(); if (locked) return { error: locked } as never; }
  try { await requireRole(...rolesFor("data.manage")); } catch { return { error: "Only a Super Admin can test mail." }; }
  const user = await getSignedInUser();
  if (!user) return { error: "Sign in again to continue." };
  const r = await sendMail(user.email, "Orqestra test message", "This is a test message from Orqestra. Your mail settings work.", { outbox: true });
  revalidatePath("/settings");
  if (r.sent) return { ok: `Test message sent to ${user.email}.` };
  if (r.stored) return { ok: "No SMTP server is set, so the test message was saved to the local outbox below." };
  return { error: r.reason ?? "The test message could not be sent." };
}
