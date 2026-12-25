// Offers (M15, FR-M15-01 to -05). Owner: Person C.
// DRAFT -> PENDING_APPROVAL -> APPROVED -> SENT -> ACCEPTED or DECLINED. A rejection returns the offer to DRAFT
// with the approver's note. The creator never approves their own offer. Sending and the reply are recorded by hand:
// no offer letter is generated (FR-M15-05). Only Recruiter, Admin and Owner can read the amount.
import { z } from "zod";
import { db } from "@/server/db";
import { requireRole, type SessionUser } from "@/server/guard";
import type { RoleName } from "@/lib/roles";
import { emitHiring } from "./pipeline";

export const CURRENCIES = ["BDT", "USD"] as const;
export type Currency = (typeof CURRENCIES)[number];
export const MAX_AMOUNT = 9_999_999_999.99;
export const MAX_NOTE = 1000;
export const AMOUNT_ROLES: RoleName[] = ["ADMIN", "SUPER_ADMIN"];
export const OFFER_STATES = ["DRAFT", "PENDING_APPROVAL", "APPROVED", "SENT", "ACCEPTED", "DECLINED"] as const;
export type OfferState = (typeof OFFER_STATES)[number];
export type ApprovalState = "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";

export const OFFER_MSG = {
  amount: "Enter the amount as a positive number with at most two decimals.",
  currency: "Choose taka (BDT) or US dollars (USD).",
  notFound: "This offer could not be found.",
  appNotFound: "This application could not be found.",
  stage: "Move the application to the Offer stage before making an offer.",
  exists: "This application already has an offer.",
  notDraft: "Only a draft offer can be changed or sent for approval.",
  noApprovers: "There is no Admin other than the creator to approve this offer. Add another Admin first.",
  notApprover: "You are not an approver on this offer, or you have already decided.",
  self: "You created this offer, so you cannot approve it.",
  note: "Say why you are rejecting the offer.",
  noteLong: `Keep the note under ${MAX_NOTE} characters.`,
  state: "The offer is not in the right state for this step. Reload the page.",
} as const;

// ---- pure rules ----

/** "85000", "85,000.50" -> "85000.50"-style string; null when invalid. Kept as a string to avoid float rounding. */
export function parseAmount(raw: unknown): string | null {
  if (typeof raw !== "string" && typeof raw !== "number") return null;
  const s = String(raw).replace(/[,\s৳$]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const n = Number(s);
  if (!(n > 0) || n > MAX_AMOUNT) return null;
  return n.toFixed(2);
}

/** "৳85,000" for BDT (Bangladeshi grouping), "$1,200.50" for USD. */
export function formatAmount(amount: string | number, currency: string): string {
  const n = Number(amount);
  const frac = Number.isInteger(n) ? 0 : 2;
  if (currency === "BDT") return `৳${n.toLocaleString("en-IN", { minimumFractionDigits: frac, maximumFractionDigits: 2 })}`;
  return `${currency === "USD" ? "$" : `${currency} `}${n.toLocaleString("en-US", { minimumFractionDigits: frac, maximumFractionDigits: 2 })}`;
}

export function canReadAmount(role: RoleName): boolean {
  return AMOUNT_ROLES.includes(role);
}

/** Approvers: active Admins other than the creator; Owners only when there is no such Admin. */
export function pickApprovers(people: { id: string; role: RoleName }[], creatorId: string): string[] {
  const admins = people.filter((p) => p.role === "ADMIN" && p.id !== creatorId).map((p) => p.id);
  if (admins.length) return admins;
  return people.filter((p) => p.role === "SUPER_ADMIN" && p.id !== creatorId).map((p) => p.id);
}

/** The offer state once every live approval is decided, or null while some are still pending. */
export function outcome(approvals: { state: string }[]): "APPROVED" | "DRAFT" | null {
  const live = approvals.filter((a) => a.state !== "CANCELLED");
  if (live.some((a) => a.state === "REJECTED")) return "DRAFT";
  if (live.length > 0 && live.every((a) => a.state === "APPROVED")) return "APPROVED";
  return null;
}

/** The step indicator (design 8). DECLINED replaces ACCEPTED as the last step. */
export function offerSteps(state: OfferState): { key: string; label: string; status: "done" | "current" | "todo" }[] {
  const last = state === "DECLINED" ? { key: "DECLINED", label: "Declined" } : { key: "ACCEPTED", label: "Accepted" };
  const steps = [
    { key: "DRAFT", label: "Draft" },
    { key: "PENDING_APPROVAL", label: "Approval" },
    { key: "APPROVED", label: "Approved" },
    { key: "SENT", label: "Sent" },
    last,
  ];
  const at = steps.findIndex((s) => s.key === state);
  return steps.map((s, i) => ({ ...s, status: i < at ? "done" : i === at ? (i === steps.length - 1 ? "done" : "current") : "todo" }));
}

// ---- store ----

export type OfferRow = { id: string; applicationId: string; state: OfferState; createdById: string | null; currency: string; amount: string | null };
export type ApprovalRow = { id: string; approverId: string; state: ApprovalState; note: string | null };

export type OfferStore = {
  application(id: string): Promise<{ id: string; stage: string; candidate: { name: string; email: string }; jobTitle: string } | null>;
  offerByApplication(applicationId: string): Promise<OfferRow | null>;
  offer(id: string): Promise<(OfferRow & { approvals: ApprovalRow[] }) | null>;
  create(i: { applicationId: string; createdById: string; currency: Currency; amount: string }): Promise<{ id: string } | null>;
  update(id: string, data: { currency: Currency; amount: string }, actorId: string): Promise<boolean>;
  /** Changes the state only if it is still `from`; extra work runs in the same transaction. */
  transition(id: string, from: OfferState, to: "PENDING_APPROVAL" | "SENT" | "ACCEPTED" | "DECLINED", extra: "submit" | "accept" | undefined, payload: unknown, actorId: string | null): Promise<boolean | { stageChanged: boolean }>;
  eligibleApprovers(): Promise<{ id: string; role: RoleName }[]>;
  decide(offerId: string, approvalId: string, state: "APPROVED" | "REJECTED", note: string | null, actorId: string): Promise<false | { next: "APPROVED" | "DRAFT" | null }>;
};

type Deps = { store: OfferStore; emit: typeof emitHiring };
export type OfferResult = { ok: true; id: string; prefillUrl?: string; stageChanged?: boolean; warning?: string } | { ok: false; error: string };
type Actor = Pick<SessionUser, "id" | "role">;

const offerInput = z.object({ currency: z.enum(CURRENCIES, { error: OFFER_MSG.currency }), amount: z.unknown() });

export async function createOfferWith(deps: Deps, actor: Actor, applicationId: string, input: { currency: string; amount: unknown }): Promise<OfferResult> {
  const p = offerInput.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0]?.message ?? OFFER_MSG.currency };
  const amount = parseAmount(p.data.amount);
  if (!amount) return { ok: false, error: OFFER_MSG.amount };
  const app = await deps.store.application(applicationId);
  if (!app) return { ok: false, error: OFFER_MSG.appNotFound };
  if (app.stage !== "OFFER") return { ok: false, error: OFFER_MSG.stage };
  if (await deps.store.offerByApplication(applicationId)) return { ok: false, error: OFFER_MSG.exists };
  const row = await deps.store.create({ applicationId, createdById: actor.id, currency: p.data.currency, amount });
  if (!row) return { ok: false, error: OFFER_MSG.exists };
  await deps.emit(actor.id, "offer.created", "Offer", row.id, { applicationId });
  return { ok: true, id: row.id };
}

export async function updateOfferWith(deps: Deps, actor: Actor, offerId: string, input: { currency: string; amount: unknown }): Promise<OfferResult> {
  const p = offerInput.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0]?.message ?? OFFER_MSG.currency };
  const amount = parseAmount(p.data.amount);
  if (!amount) return { ok: false, error: OFFER_MSG.amount };
  const offer = await deps.store.offer(offerId);
  if (!offer) return { ok: false, error: OFFER_MSG.notFound };
  if (offer.state !== "DRAFT") return { ok: false, error: OFFER_MSG.notDraft };
  if (!(await deps.store.update(offerId, { currency: p.data.currency, amount }, actor.id))) return { ok: false, error: OFFER_MSG.notDraft };
  await deps.emit(actor.id, "offer.updated", "Offer", offerId);
  return { ok: true, id: offerId };
}

export async function submitOfferWith(deps: Deps, actor: Actor, offerId: string): Promise<OfferResult> {
  const offer = await deps.store.offer(offerId);
  if (!offer) return { ok: false, error: OFFER_MSG.notFound };
  if (offer.state !== "DRAFT") return { ok: false, error: OFFER_MSG.notDraft };
  // An offer made before the creator was recorded counts the submitter as the creator.
  const creator = offer.createdById ?? actor.id;
  const approvers = pickApprovers(await deps.store.eligibleApprovers(), creator);
  if (approvers.length === 0) return { ok: false, error: OFFER_MSG.noApprovers };
  if (!(await deps.store.transition(offerId, "DRAFT", "PENDING_APPROVAL", "submit", { approvers, creator }, actor.id))) return { ok: false, error: OFFER_MSG.state };
  await deps.emit(actor.id, "offer.submitted", "Offer", offerId, { approvers: approvers.length });
  return { ok: true, id: offerId };
}

export async function decideApprovalWith(deps: Deps, actor: Actor, offerId: string, decision: "APPROVED" | "REJECTED", note?: string | null): Promise<OfferResult> {
  const offer = await deps.store.offer(offerId);
  if (!offer) return { ok: false, error: OFFER_MSG.notFound };
  if (offer.createdById === actor.id) return { ok: false, error: OFFER_MSG.self };
  if (offer.state !== "PENDING_APPROVAL") return { ok: false, error: OFFER_MSG.state };
  const mine = offer.approvals.find((a) => a.approverId === actor.id && a.state === "PENDING");
  if (!mine) return { ok: false, error: OFFER_MSG.notApprover };
  const text = (note ?? "").trim();
  if (decision === "REJECTED" && text.length < 3) return { ok: false, error: OFFER_MSG.note };
  if (text.length > MAX_NOTE) return { ok: false, error: OFFER_MSG.noteLong };
  const decided = await deps.store.decide(offerId, mine.id, decision, text || null, actor.id);
  if (!decided) return { ok: false, error: OFFER_MSG.notApprover };
  const next = decided.next;
  await deps.emit(actor.id, "offer.approval.decided", "Offer", offerId, { decision, ...(next ? { offerState: next } : {}) });
  return { ok: true, id: offerId };
}

export async function markWith(deps: Deps, actor: Actor, offerId: string, to: "SENT" | "ACCEPTED" | "DECLINED"): Promise<OfferResult> {
  const offer = await deps.store.offer(offerId);
  if (!offer) return { ok: false, error: OFFER_MSG.notFound };
  const from: OfferState = to === "SENT" ? "APPROVED" : "SENT";
  if (offer.state !== from) return { ok: false, error: OFFER_MSG.state };
  const transition = await deps.store.transition(offerId, from, to, to === "ACCEPTED" ? "accept" : undefined, undefined, actor.id);
  if (!transition) return { ok: false, error: OFFER_MSG.state };
  await deps.emit(actor.id, `offer.${to.toLowerCase()}`, "Offer", offerId);
  if (to !== "ACCEPTED") return { ok: true, id: offerId };
  await deps.emit(actor.id, "application.stage_changed", "Application", offer.applicationId, { from: "OFFER", to: "HIRED", via: "offer accepted" });
  const app = await deps.store.application(offer.applicationId);
  return { ok: true, id: offerId, ...(typeof transition === "object" ? { stageChanged: transition.stageChanged } : {}), prefillUrl: app ? employeePrefillUrl({ name: app.candidate.name, email: app.candidate.email, title: app.jobTitle }) : undefined };
}

/** A's new-employee form, prefilled with what the hire already gave us. */
export function employeePrefillUrl(p: { name: string; email: string; title: string }): string {
  return `/employees/new?prefill=${encodeURIComponent(JSON.stringify(p))}`;
}

// ---- database ----

const toRow = (o: { id: string; applicationId: string; state: string; createdById: string | null; currency: string; amount: { toString(): string } | null }): OfferRow => ({
  id: o.id, applicationId: o.applicationId, state: o.state as OfferState, createdById: o.createdById, currency: o.currency, amount: o.amount ? o.amount.toString() : null,
});

export const prismaOfferStore: OfferStore = {
  application: async (id) => {
    const a = await db.application.findUnique({ where: { id }, select: { id: true, stage: true, candidate: { select: { name: true, email: true } }, job: { select: { title: true } } } });
    return a ? { id: a.id, stage: a.stage, candidate: a.candidate, jobTitle: a.job.title } : null;
  },
  offerByApplication: async (applicationId) => {
    const o = await db.offer.findUnique({ where: { applicationId } });
    return o ? toRow(o) : null;
  },
  offer: async (id) => {
    const o = await db.offer.findUnique({ where: { id }, include: { approvals: true } });
    return o ? { ...toRow(o), approvals: o.approvals.map((a) => ({ id: a.id, approverId: a.approverId, state: a.state as ApprovalState, note: a.note })) } : null;
  },
  create: async (i) => {
    try {
      return await db.$transaction(async (tx) => {
        const row = await tx.offer.create({ data: i, select: { id: true } });
        await tx.event.create({ data: { actorId: i.createdById, verb: "offer.created", subjectType: "Offer", subjectId: row.id, meta: { applicationId: i.applicationId } } });
        return row;
      });
    } catch (error) {
      if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") return null;
      throw error;
    }
  },
  update: (id, data, actorId) => db.$transaction(async (tx) => {
    const updated = await tx.offer.updateMany({ where: { id, state: "DRAFT" }, data });
    if (!updated.count) return false;
    await tx.event.create({ data: { actorId, verb: "offer.updated", subjectType: "Offer", subjectId: id } });
    return true;
  }),
  transition: (id, from, to, extra, payload, actorId) =>
    db.$transaction(async (tx) => {
      const now = new Date();
      let stageChanged = false;
      const r = await tx.offer.updateMany({
        where: { id, state: from },
        data: { state: to, ...(to === "ACCEPTED" || to === "DECLINED" ? { decidedAt: now } : {}) },
      });
      if (r.count !== 1) return false;
      if (extra === "submit") {
        const { approvers, creator } = payload as { approvers: string[]; creator: string };
        await tx.offerApproval.deleteMany({ where: { offerId: id } });
        await tx.offerApproval.createMany({ data: approvers.map((approverId) => ({ offerId: id, approverId })) });
        await tx.offer.updateMany({ where: { id, createdById: null }, data: { createdById: creator } });
      }
      if (extra === "accept") {
        const o = await tx.offer.findUnique({ where: { id }, select: { applicationId: true } });
        if (o) {
          const changed = await tx.application.updateMany({ where: { id: o.applicationId, stage: "OFFER" }, data: { stage: "HIRED", stageChangedAt: now, rejectionReason: null } });
          stageChanged = changed.count === 1;
          if (changed.count) await tx.event.create({ data: { actorId, verb: "application.stage_changed", subjectType: "Application", subjectId: o.applicationId, meta: { from: "OFFER", to: "HIRED", via: "offer accepted" } } });
        }
      }
      const verb = extra === "submit" ? "offer.submitted" : `offer.${to.toLowerCase()}`;
      const meta = extra === "submit" ? { approvers: (payload as { approvers: string[] }).approvers.length } : undefined;
      await tx.event.create({ data: { actorId, verb, subjectType: "Offer", subjectId: id, ...(meta ? { meta } : {}) } });
      return extra === "accept" ? { stageChanged } : true;
    }),
  eligibleApprovers: async () =>
    (await db.user.findMany({ where: { active: true, role: { in: ["ADMIN", "SUPER_ADMIN"] } }, select: { id: true, role: true } })) as { id: string; role: RoleName }[],
  decide: (offerId, approvalId, state, note, actorId) => db.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "Offer" WHERE id = ${offerId} AND state = 'PENDING_APPROVAL' FOR UPDATE`;
    if (!locked.length) return false;
    const changed = await tx.offerApproval.updateMany({ where: { id: approvalId, offerId, approverId: actorId, state: "PENDING" }, data: { state, note, decidedAt: new Date() } });
    if (!changed.count) return false;
    const approvals = await tx.offerApproval.findMany({ where: { offerId }, select: { state: true } });
    const next = outcome(approvals);
    if (next) {
      await tx.offer.update({ where: { id: offerId }, data: { state: next, ...(next === "APPROVED" ? { decidedAt: new Date() } : {}) } });
      if (next === "DRAFT") await tx.offerApproval.updateMany({ where: { offerId, state: "PENDING" }, data: { state: "CANCELLED", decidedAt: new Date() } });
    }
    await tx.event.create({ data: { actorId, verb: "offer.approval.decided", subjectType: "Offer", subjectId: offerId, meta: { decision: state, ...(next ? { offerState: next } : {}) } } });
    return { next };
  }),
};

// Production stores persist audit events atomically; pure-rule tests inject an emitter.
const deps: Deps = { store: prismaOfferStore, emit: async () => null };
const TEAM = ["ADMIN", "SUPER_ADMIN"] as const;

export async function createOffer(applicationId: string, input: { currency: string; amount: unknown }) {
  return createOfferWith(deps, await requireRole(...TEAM), applicationId, input);
}
export async function updateOffer(offerId: string, input: { currency: string; amount: unknown }) {
  return updateOfferWith(deps, await requireRole(...TEAM), offerId, input);
}
export async function submitOffer(offerId: string) {
  return submitOfferWith(deps, await requireRole(...TEAM), offerId);
}
export async function decideApproval(offerId: string, decision: "APPROVED" | "REJECTED", note?: string | null) {
  return decideApprovalWith(deps, await requireRole("ADMIN", "SUPER_ADMIN"), offerId, decision, note);
}
export async function markSent(offerId: string) {
  const result = await markWith(deps, await requireRole(...TEAM), offerId, "SENT");
  if (result.ok) {
    // The candidate is emailed the offer (with the link to read and answer it). A mail failure is reported, not fatal.
    const { sendOfferEmail } = await import("./offer-letter");
    const o = await db.offer.findUnique({ where: { id: offerId }, select: { applicationId: true } });
    if (o && !(await sendOfferEmail(o.applicationId)).sent) return { ...result, warning: "Marked as sent, but the email to the candidate was not sent. The offer is still on their My applications page." };
  }
  return result;
}
export async function markAccepted(offerId: string) {
  const user = await requireRole(...TEAM);
  const offer = await prismaOfferStore.offer(offerId);
  const result = await markWith(deps, user, offerId, "ACCEPTED");
  if (result.ok && result.stageChanged && offer) {
    const { sendStageEmail } = await import("./mail");
    if (!(await sendStageEmail(offer.applicationId, "HIRED")).sent) return { ...result, warning: "Offer accepted, but the candidate email was not sent. Contact the candidate separately." };
  }
  return result;
}
export async function markDeclined(offerId: string) {
  return markWith(deps, await requireRole(...TEAM), offerId, "DECLINED");
}

/** What the application page shows. The amount is null and `hidden` is true for roles that may not read it. */
export async function getOffer(applicationId: string) {
  const viewer = await requireRole("ADMIN", "SUPER_ADMIN");
  const o = await db.offer.findUnique({ where: { applicationId }, include: { approvals: true } });
  if (!o) return null;
  const ids = [...new Set([...o.approvals.map((a) => a.approverId), ...(o.createdById ? [o.createdById] : [])])];
  const names = ids.length ? Object.fromEntries((await db.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } })).map((u) => [u.id, u.name])) : {};
  const readable = canReadAmount(viewer.role);
  const approvals = o.approvals
    .filter((a) => a.state !== "CANCELLED")
    .map((a) => ({ id: a.id, approverId: a.approverId, name: (names[a.approverId] as string | undefined) ?? "Former user", state: a.state as ApprovalState, note: a.note, decidedAt: a.decidedAt }));
  const lastRejection = o.state === "DRAFT" ? approvals.filter((a) => a.state === "REJECTED").sort((a, b) => (b.decidedAt?.getTime() ?? 0) - (a.decidedAt?.getTime() ?? 0))[0] ?? null : null;
  return {
    id: o.id,
    state: o.state as OfferState,
    currency: o.currency,
    amount: readable && o.amount ? o.amount.toString() : null,
    amountText: readable && o.amount ? formatAmount(o.amount.toString(), o.currency) : "Hidden",
    hidden: !readable,
    createdBy: o.createdById ? ((names[o.createdById] as string | undefined) ?? "Former user") : null,
    approvals,
    lastRejection,
    canEdit: readable && o.state === "DRAFT",
    canManage: readable,
    canDecide: o.state === "PENDING_APPROVAL" && o.createdById !== viewer.id && approvals.some((a) => a.approverId === viewer.id && a.state === "PENDING"),
  };
}
