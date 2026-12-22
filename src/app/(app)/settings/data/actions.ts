"use server";
import { demoLock } from "@/lib/demo-site";
import { revalidatePath } from "next/cache";
import { Forbidden } from "@/server/guard";
import { findCandidateByEmail, runRetentionNow, startAnonymisation, type CandidateLookup } from "@/server/rights";
import { actionIp, heavyActionThrottle, ipKey } from "@/server/throttle";

export type LookupState = { error?: string; candidate?: CandidateLookup | null; searched?: string };
export type ActionResult = { ok: boolean; message: string };
export type RetentionState = { error?: string; summary?: { considered: number; anonymised: number } };

export async function lookupCandidateAction(_p: LookupState, fd: FormData): Promise<LookupState> {
  const email = String(fd.get("email") ?? "").trim();
  if (!email) return { error: "Enter an email address." };
  try {
    return { candidate: await findCandidateByEmail(email), searched: email };
  } catch (e) {
    if (e instanceof Forbidden) return { error: "You do not have access to this." };
    throw e;
  }
}

export async function anonymiseCandidateAction(candidateId: string): Promise<ActionResult> {
  { const locked = demoLock(); if (locked) return { ok: false, message: locked }; }
  try {
    const r = await startAnonymisation({ candidateId });
    revalidatePath("/settings/data");
    return { ok: true, message: r.alreadyAnonymised ? "This candidate was already anonymised." : "Candidate anonymised." };
  } catch (e) {
    if (e instanceof Forbidden) return { ok: false, message: "You do not have access to this." };
    return { ok: false, message: "Anonymisation could not be completed. Some details may already be removed; file deletion may still be pending. Retry later." };
  }
}

export async function runRetentionAction(): Promise<RetentionState> {
  { const locked = demoLock(); if (locked) return { error: locked } as never; }
  if (!heavyActionThrottle.hit(`retention:${ipKey(await actionIp())}`).allowed) {
    return { error: "Please wait a moment before running retention again." };
  }
  try {
    const { considered, anonymised } = await runRetentionNow();
    revalidatePath("/settings/data");
    return { summary: { considered, anonymised } };
  } catch (e) {
    if (e instanceof Forbidden) return { error: "You do not have access to this." };
    return { error: "The retention run failed. Try again." };
  }
}
