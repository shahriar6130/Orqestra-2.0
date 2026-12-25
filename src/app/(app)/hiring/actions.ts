"use server";

import { revalidatePath } from "next/cache";
import { AiUnavailable } from "@/server/ai/client";
import { EvidenceError, evaluateApplication, verifyCriterion } from "@/server/evidence";
import { Forbidden, requireRole } from "@/server/guard";
import { addDocumentText, type AddTextResult } from "@/server/hiring/documents";
import { draftCriteria, type DraftResult } from "@/server/hiring/draft-criteria";
import { scheduleInterview, type InterviewInput } from "@/server/hiring/interviews";
import { sendInterviewEmail } from "@/server/hiring/mail";
import { createJob, publishJob, setJobOnWebsite, updateJob, type JobInput } from "@/server/hiring/jobs";
import { createOffer, decideApproval, markAccepted, markDeclined, markSent, submitOffer, updateOffer } from "@/server/hiring/offers";
import { moveStage } from "@/server/hiring/pipeline";
import { createPortalLink } from "@/server/hiring/portal";
import { addScorecard, type ScorecardInput } from "@/server/hiring/scorecards";

const NO_ACCESS = { ok: false as const, error: "You do not have access to do this." };

async function guarded<T>(fn: () => Promise<T>): Promise<T | typeof NO_ACCESS | { ok: false; error: string }> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof Forbidden) return NO_ACCESS;
    console.error("hiring action failed", e);
    return { ok: false, error: "Something went wrong. Please try again." };
  }
}

export async function createJobAction(input: JobInput): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const r = await guarded(() => createJob(input));
  if (r.ok) revalidatePath("/hiring");
  return r;
}

export async function updateJobAction(id: string, input: JobInput) {
  return guarded(() => updateJob(id, input));
}

export async function publishJobAction(id: string) {
  return guarded(() => publishJob(id));
}

export async function setJobOnWebsiteAction(id: string, on: boolean) {
  const r = await guarded(() => setJobOnWebsite(id, on));
  if (r.ok) { revalidatePath("/hiring"); revalidatePath(`/hiring/jobs/${id}`); }
  return r;
}

export async function addDocumentTextAction(documentId: string, text: string): Promise<AddTextResult> {
  return guarded(() => addDocumentText(documentId, text)) as Promise<AddTextResult>;
}

// ---------- evidence-checked review (C-6) ----------

export type EvidenceActionResult = { ok: true } | { ok: false; error: string; aiUnavailable?: boolean };

const AI_DOWN = "AI is unavailable. You can continue manually.";

async function evidenceGuarded(fn: () => Promise<unknown>): Promise<EvidenceActionResult> {
  try {
    await fn();
    return { ok: true };
  } catch (e) {
    if (e instanceof Forbidden) return NO_ACCESS;
    if (e instanceof AiUnavailable) return { ok: false, error: AI_DOWN, aiUnavailable: true };
    if (e instanceof EvidenceError) return { ok: false, error: e.message };
    console.error("evidence action failed", e);
    return { ok: false, error: "Something went wrong. Please try again." };
  }
}

export async function runEvidenceCheckAction(applicationId: string): Promise<EvidenceActionResult> {
  return evidenceGuarded(async () => {
    const user = await requireRole("ADMIN", "SUPER_ADMIN");
    await evaluateApplication(applicationId, user.id);
    revalidatePath(`/hiring/applications/${applicationId}`);
  });
}

export async function verifyCriterionAction(applicationId: string, evaluationId: string, criterionId: string): Promise<EvidenceActionResult> {
  return evidenceGuarded(async () => {
    const user = await requireRole("ADMIN", "SUPER_ADMIN");
    await verifyCriterion(evaluationId, criterionId, user.id);
    revalidatePath(`/hiring/applications/${applicationId}`);
  });
}

export async function suggestCriteriaAction(jobTitle: string, description: string, existing: string[] = []): Promise<DraftResult> {
  try {
    return await draftCriteria(jobTitle, description, Array.isArray(existing) ? existing.map(String) : []);
  } catch (e) {
    if (e instanceof Forbidden) return NO_ACCESS;
    console.error("suggest criteria failed", e);
    return { ok: false, error: "Something went wrong. Write the criteria by hand." };
  }
}

// ---------- pipeline, interviews, scorecards (C-14) ----------

export type PipelineActionResult = { ok: true; warning?: string } | { ok: false; error: string };

export async function moveStageAction(applicationId: string, jobId: string, stage: string, reason?: string): Promise<PipelineActionResult> {
  const r = await guarded(() => moveStage(applicationId, stage, reason));
  if (r.ok) {
    revalidatePath(`/hiring/jobs/${jobId}`);
    revalidatePath(`/hiring/applications/${applicationId}`);
    revalidatePath("/hiring");
    return { ok: true, warning: r.warning };
  }
  return r;
}

export async function scheduleInterviewAction(input: InterviewInput): Promise<PipelineActionResult> {
  const r = await guarded(() => scheduleInterview(input));
  if (r.ok) {
    revalidatePath(`/hiring/applications/${input.applicationId}`);
    revalidatePath("/portal/interviews", "layout");
    return { ok: true, ...(r.mailSent ? {} : { warning: "Interview saved, but the appointment email was not confirmed. Retry from the interview list or contact the candidate." }) };
  }
  return r;
}

export async function retryInterviewEmailAction(interviewId: string, applicationId: string): Promise<PipelineActionResult> {
  const result = await guarded(async () => { await requireRole("ADMIN", "SUPER_ADMIN"); return sendInterviewEmail(interviewId); });
  if ("ok" in result) return result;
  revalidatePath(`/hiring/applications/${applicationId}`);
  return { ok: true, ...(!result.sent ? { warning: result.reason ?? "Email not confirmed." } : {}) };
}

export async function addScorecardAction(input: ScorecardInput): Promise<PipelineActionResult> {
  const r = await guarded(() => addScorecard(input));
  if (r.ok) {
    revalidatePath(`/hiring/applications/${input.applicationId}`);
    revalidatePath("/portal/interviews", "layout");
    return { ok: true };
  }
  return r;
}

// ---------- offers (C-15) ----------

export type OfferActionResult = { ok: true; prefillUrl?: string; warning?: string } | { ok: false; error: string };

async function offerAction(applicationId: string, fn: () => Promise<{ ok: true; prefillUrl?: string; warning?: string } | { ok: false; error: string }>): Promise<OfferActionResult> {
  const r = await guarded(fn);
  if (!r.ok) return r;
  revalidatePath(`/hiring/applications/${applicationId}`);
  return { ok: true, prefillUrl: r.prefillUrl, warning: r.warning };
}

export async function offerStepAction(
  applicationId: string,
  step: { kind: "create"; currency: string; amount: string } | { kind: "update"; offerId: string; currency: string; amount: string }
    | { kind: "submit" | "sent" | "accepted" | "declined"; offerId: string } | { kind: "decide"; offerId: string; decision: "APPROVED" | "REJECTED"; note?: string },
): Promise<OfferActionResult> {
  return offerAction(applicationId, () => {
    switch (step.kind) {
      case "create": return createOffer(applicationId, step);
      case "update": return updateOffer(step.offerId, step);
      case "submit": return submitOffer(step.offerId);
      case "decide": return decideApproval(step.offerId, step.decision, step.note);
      case "sent": return markSent(step.offerId);
      case "accepted": return markAccepted(step.offerId);
      case "declined": return markDeclined(step.offerId);
    }
  });
}

// ---------- candidate portal link (C-16) ----------

/** A fresh 7-day portal link, for recruiters to pass on when email is not set up. */
export async function portalLinkAction(applicationId: string): Promise<{ ok: true; link: string } | { ok: false; error: string }> {
  return guarded(async () => {
    await requireRole("ADMIN", "SUPER_ADMIN");
    return { ok: true as const, link: await createPortalLink(applicationId) };
  });
}
