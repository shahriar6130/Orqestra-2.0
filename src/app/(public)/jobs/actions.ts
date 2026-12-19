"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { actionIp } from "@/server/throttle";
import { advance, beginInterview, InterviewError, submitAnswer } from "@/server/hiring/ai-interview";
import { completeLink, getCandidate, requestAccount, requestReset, signInCandidate, signInDemoCandidate, signOutCandidate } from "@/server/hiring/candidate-auth";

export type FormState = { error?: string; ok?: string; demoLink?: string };

const safeNext = (v: FormDataEntryValue | null): string => {
  const s = typeof v === "string" ? v : "";
  return s.startsWith("/jobs") && !s.startsWith("//") && !s.includes("\\") ? s : "/jobs/me";
};

export async function signUpAction(_p: FormState, form: FormData): Promise<FormState> {
  const r = await requestAccount({ name: form.get("name"), email: form.get("email") }, await actionIp());
  if (!r.ok) return { error: r.error };
  return r.demoLink ? { ok: "Demo: there is no inbox here, so use this link instead of the email.", demoLink: r.demoLink } : { ok: "Check your email. We sent a link to confirm your address and choose a password." };
}

export async function signInAction(_p: FormState, form: FormData): Promise<FormState> {
  const r = await signInCandidate(form.get("email"), form.get("password"), await actionIp());
  if (!r.ok) return { error: r.error };
  redirect(safeNext(form.get("next")));
}

export async function forgotAction(_p: FormState, form: FormData): Promise<FormState> {
  const r = await requestReset(form.get("email"), await actionIp());
  return r.ok ? { ok: "If that address has an account, a link is on its way." } : { error: r.error };
}

export async function setPasswordAction(_p: FormState, form: FormData): Promise<FormState> {
  const password = String(form.get("password") ?? "");
  if (password !== String(form.get("again") ?? "")) return { error: "The two passwords do not match." };
  const r = await completeLink(String(form.get("token") ?? ""), password);
  if (!r.ok) return { error: r.error };
  redirect(safeNext(form.get("next")));
}

export async function demoCandidateAction(): Promise<void> {
  if (await signInDemoCandidate()) redirect("/jobs/me");
  redirect("/jobs/sign-in");
}

export async function signOutAction(): Promise<void> {
  await signOutCandidate();
  redirect("/jobs");
}

export async function startInterviewAction(applicationId: string): Promise<FormState> {
  const c = await getCandidate();
  if (!c) return { error: "Sign in again to continue." };
  try { await beginInterview(c.id, applicationId); } catch (e) { if (e instanceof InterviewError) return { error: e.message }; throw e; }
  revalidatePath(`/jobs/me/interview/${applicationId}`);
  return {};
}

export async function answerAction(applicationId: string, answer: string): Promise<FormState> {
  const c = await getCandidate();
  if (!c) return { error: "Sign in again to continue." };
  try { await submitAnswer(c.id, applicationId, answer); } catch (e) { if (e instanceof InterviewError) return { error: e.message }; throw e; }
  revalidatePath(`/jobs/me/interview/${applicationId}`);
  return {};
}

/** Picks up an interview whose last answer was saved but whose next step never ran. */
export async function resumeInterviewAction(applicationId: string): Promise<FormState> {
  const c = await getCandidate();
  if (!c) return { error: "Sign in again to continue." };
  await advance(c.id, applicationId);
  revalidatePath(`/jobs/me/interview/${applicationId}`);
  return {};
}
