"use server";
import { revalidatePath } from "next/cache";
import { getCandidate } from "@/server/hiring/candidate-auth";
import { respondToOffer } from "@/server/hiring/offer-letter";
import { chooseSlot } from "@/server/hiring/slots";

type R = { ok: true } | { ok: false; error: string };
const signedIn = async () => { const me = await getCandidate(); return me; };

export async function chooseSlotAction(requestId: string, slotIso: string): Promise<R> {
  const me = await signedIn();
  if (!me) return { ok: false, error: "Sign in again to choose a time." };
  const r = await chooseSlot(me.id, requestId, slotIso);
  revalidatePath("/jobs/me");
  return r.ok ? { ok: true } : r;
}

export async function respondOfferAction(applicationId: string, answer: { decision: "accept" | "decline"; typedName?: string; reason?: string }): Promise<R> {
  const me = await signedIn();
  if (!me) return { ok: false, error: "Sign in again to reply." };
  const r = await respondToOffer(me.id, applicationId, answer);
  revalidatePath("/jobs/me");
  return r;
}
