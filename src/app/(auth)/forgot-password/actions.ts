"use server";
// Issue #10: self-service password reset from the sign-in screens.
// The answer never says whether an account exists. Without an email service the link goes to the local
// outbox on the computer that runs Orqestra (issue #32), so a Super Admin can still recover access.
import { createLoginToken, LoginTokenUnavailable, TOKEN_HOURS } from "@/server/auth-tokens";
import { dbForWorkspace } from "@/server/db";
import { emit } from "@/server/events";
import { sendMail } from "@/server/mail";
import { primeSettings } from "@/server/blobstore";
import { activeTransport } from "@/server/mail-settings";
import { isSetupComplete } from "@/server/org/setup";
import { recordLogbookEvent } from "@/server/platform/logbook";
import { actionIp, emailKey, heavyActionThrottle, ipKey } from "@/server/throttle";
import { redirect } from "next/navigation";

export type ForgotState = { sent?: boolean; outbox?: boolean; error?: string };

export async function requestPasswordReset(_prev: ForgotState, formData: FormData): Promise<ForgotState> {
  if (!(await isSetupComplete())) redirect("/setup");
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(email) || email.length > 254) return { error: "Enter the email you sign in with." };
  await primeSettings();
  const outbox = activeTransport().kind !== "brevo";
  if (!heavyActionThrottle.hit(ipKey(await actionIp())).allowed || !heavyActionThrottle.hit(emailKey(email)).allowed) {
    return { error: "Too many requests. Wait a few minutes and try again." };
  }
  const user = await dbForWorkspace("real").user.findUnique({ where: { email }, select: { id: true, active: true, onboardingPending: true, passwordHash: true } });
  if (user?.active && !user.onboardingPending && user.passwordHash) {
    try {
      const { link } = await createLoginToken("RESET", user.id);
      await emit(user.id, "user.reset_requested", "User", user.id).catch(() => recordLogbookEvent("database.operation_failed"));
      const mail = await sendMail(email, "Reset your Orqestra password",
        `Someone asked to reset the password for ${email}. If it was you, choose a new password with this one-time link. It expires in ${TOKEN_HOURS.RESET} hours:\n${link}\n\nIf it was not you, ignore this message.`, { outbox: true });
      await recordLogbookEvent(mail.sent || mail.stored ? "invite.delivered" : "invite.delivery_failed");
    } catch (error) {
      if (!(error instanceof LoginTokenUnavailable)) await recordLogbookEvent("invite.delivery_failed");
    }
  }
  return outbox ? { sent: true, outbox: true } : { sent: true };
}
