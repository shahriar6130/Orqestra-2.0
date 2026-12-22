"use server";
import { demoLock } from "@/lib/demo-site";
// Super Admin sets up outgoing email from Settings → Email. Saving needs the person's password again;
// the Brevo API key is stored server-side and never sent back to the browser.
import { revalidatePath } from "next/cache";
import { rolesFor } from "@/lib/roles";
import { confirmPassword } from "@/server/confirm-password";
import { emit } from "@/server/events";
import { Forbidden, requireRole } from "@/server/guard";
import { checkEmailService, sendMail } from "@/server/mail";
import { parseSender, readMailSettings, saveMailSettings } from "@/server/mail-settings";
import { getSignedInUser } from "@/server/current-user";

export type MailFormState = { error?: string; ok?: string };

export async function saveMailAction(_prev: MailFormState, form: FormData): Promise<MailFormState> {
  { const locked = demoLock(); if (locked) return { error: locked } as never; }
  try {
    const actor = await requireRole(...rolesFor("data.manage"));
    const check = await confirmPassword(form.get("password"));
    if (!check.ok) return { error: check.error };
    const old = readMailSettings();
    const mode = form.get("mode") === "brevo" ? "brevo" : "outbox";
    const from = String(form.get("from") ?? "").trim() || undefined;
    if (mode === "outbox") {
      await saveMailSettings({ mode, from });
    } else {
      const apiKey = String(form.get("apiKey") ?? "").trim() || old.brevo?.apiKey;
      if (!apiKey) return { error: "Paste the API key from Brevo." };
      if (!from || !parseSender(from)) return { error: "Enter the sender as Name <address@yourcompany.com>. The address must be a sender you verified in Brevo." };
      await saveMailSettings({ mode, from, brevo: { apiKey } });
    }
    await emit(actor.id, "settings.updated", "Settings", "mail", { mail: mode });
    revalidatePath("/settings");
    return { ok: mode === "brevo" ? "Saved. Use Test connection to check the key." : "Local outbox selected. Messages are saved on this computer, not emailed." };
  } catch (error) {
    if (error instanceof Forbidden) return { error: "Only a Super Admin can change email settings." };
    if (error instanceof Error && error.name === "ZodError") return { error: "Check the API key." };
    throw error;
  }
}

export async function testMailAction(): Promise<MailFormState> {
  { const locked = demoLock(); if (locked) return { error: locked } as never; }
  try { await requireRole(...rolesFor("data.manage")); } catch { return { error: "Only a Super Admin can test email." }; }
  const r = await checkEmailService();
  return r.ok ? { ok: r.detail } : { error: r.detail };
}

export async function sendTestMailAction(): Promise<MailFormState> {
  { const locked = demoLock(); if (locked) return { error: locked } as never; }
  try { await requireRole(...rolesFor("data.manage")); } catch { return { error: "Only a Super Admin can test email." }; }
  const user = await getSignedInUser();
  if (!user) return { error: "Sign in again to continue." };
  const r = await sendMail(user.email, "Orqestra test message", "This is a test message from Orqestra. Your email settings work.", { outbox: true });
  revalidatePath("/settings");
  if (r.sent) return { ok: `Test message sent to ${user.email}.` };
  if (r.stored) return { ok: "No email service is set up, so the test message was saved to the local outbox below." };
  return { error: r.reason ?? "The test message could not be sent." };
}
