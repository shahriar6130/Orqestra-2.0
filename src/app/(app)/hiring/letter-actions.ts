"use server";
import { revalidatePath } from "next/cache";
import { Forbidden } from "@/server/guard";
import { saveLetterDetails } from "@/server/hiring/offer-letter";
import { cancelSlots, offerSlots } from "@/server/hiring/slots";

type R = { ok: true } | { ok: false; error: string };
async function guard(fn: () => Promise<R>): Promise<R> {
  try { return await fn(); } catch (e) { if (e instanceof Forbidden) return { ok: false, error: "You cannot do this." }; throw e; }
}

export async function saveLetterAction(applicationId: string, offerId: string, raw: { startDate: string; validUntil: string; terms: string }): Promise<R> {
  return guard(async () => { const r = await saveLetterDetails(offerId, raw); revalidatePath(`/hiring/applications/${applicationId}`); return r; });
}

export async function offerSlotsAction(input: { applicationId: string; slots: string[]; interviewerIds: string[]; mode: string; meetingDetails?: string }): Promise<R> {
  return guard(async () => { const r = await offerSlots(input); revalidatePath(`/hiring/applications/${input.applicationId}`); return r; });
}

export async function cancelSlotsAction(applicationId: string, requestId: string): Promise<R> {
  return guard(async () => { await cancelSlots(requestId); revalidatePath(`/hiring/applications/${applicationId}`); return { ok: true }; });
}
