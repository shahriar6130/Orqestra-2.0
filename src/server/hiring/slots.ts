// Let the candidate pick the interview time. HR offers 2 to 5 times (Dhaka time) with the interviewers; the candidate
// picks one on their applications page and the interview is booked the same way as when HR books it by hand.
import { randomUUID } from "node:crypto";
import { db } from "@/server/db";
import { emit } from "@/server/events";
import { requireRole } from "@/server/guard";
import { sendMail } from "@/server/mail";
import { publicPortalBase } from "@/server/public-portal-url";
import { dhakaLocalToUtc, INTERVIEW_MSG, INTERVIEWER_ROLES, MAX_INTERVIEWERS, MODES, DURATION_MIN, prismaInterviewStore, scheduleInterviewWith } from "./interviews";

export const MAX_SLOTS = 5;
export const MIN_SLOTS = 2;
export class SlotError extends Error {}

const dhakaLocal = (d: Date) => new Date(d.getTime() + 6 * 3_600_000).toISOString().slice(0, 16);
const orgName = async () => (await db.organisation.findFirst({ select: { name: true } }))?.name ?? "Orqestra";

export type SlotRequestView = { id: string; slots: string[]; mode: string; interviewerNames: string[]; state: string; chosenAt: string | null; interviewAt: string | null };

/** Interviewers with an interview within an hour of the time are busy. */
async function busy(interviewerIds: string[], at: Date): Promise<boolean> {
  const span = DURATION_MIN * 60_000;
  return Boolean(await db.interview.findFirst({ where: { interviewerIds: { hasSome: interviewerIds }, scheduledAt: { gt: new Date(at.getTime() - span), lt: new Date(at.getTime() + span) } }, select: { id: true } }));
}

export async function offerSlots(input: { applicationId: string; slots: string[]; interviewerIds: string[]; mode: string; meetingDetails?: string }): Promise<{ ok: true } | { ok: false; error: string }> {
  const me = await requireRole("ADMIN", "SUPER_ADMIN");
  const when = [...new Set(input.slots.map((s) => s.trim()).filter(Boolean))].map((s) => ({ s, at: dhakaLocalToUtc(s) }));
  if (when.some((w) => !w.at)) return { ok: false, error: INTERVIEW_MSG.when };
  const slots = when.map((w) => w.at!).sort((a, b) => a.getTime() - b.getTime());
  if (slots.length < MIN_SLOTS) return { ok: false, error: `Offer at least ${MIN_SLOTS} different times, so the candidate has a choice.` };
  if (slots.length > MAX_SLOTS) return { ok: false, error: `Offer at most ${MAX_SLOTS} times.` };
  if (slots.some((a) => a.getTime() <= Date.now())) return { ok: false, error: INTERVIEW_MSG.past };
  if (slots.some((a) => a.getTime() > Date.now() + 120 * 86_400_000)) return { ok: false, error: "Offer times within the next 4 months." };
  const ids = [...new Set(input.interviewerIds)];
  if (!ids.length) return { ok: false, error: INTERVIEW_MSG.who };
  if (ids.length > MAX_INTERVIEWERS) return { ok: false, error: INTERVIEW_MSG.tooMany };
  if (!(MODES as readonly string[]).includes(input.mode)) return { ok: false, error: INTERVIEW_MSG.mode };
  const ok = await db.user.count({ where: { id: { in: ids }, active: true, role: { in: [...INTERVIEWER_ROLES] } } });
  if (ok !== ids.length) return { ok: false, error: INTERVIEW_MSG.badWho };
  const app = await db.application.findUnique({ where: { id: input.applicationId }, select: { stage: true, candidate: { select: { name: true, email: true } }, job: { select: { title: true } } } });
  if (!app) return { ok: false, error: INTERVIEW_MSG.notFound };
  if (app.stage === "REJECTED" || app.stage === "HIRED") return { ok: false, error: INTERVIEW_MSG.closed };
  const row = await db.$transaction(async (tx) => {
    await tx.interviewSlotRequest.updateMany({ where: { applicationId: input.applicationId, state: "OPEN" }, data: { state: "CANCELLED" } });
    return tx.interviewSlotRequest.create({ data: { applicationId: input.applicationId, slots, interviewerIds: ids, mode: input.mode, meetingDetails: input.meetingDetails?.trim().slice(0, 1000) || null, requestedById: me.id } });
  });
  await emit(me.id, "interview.slots_offered", "Application", input.applicationId, { requestId: row.id, count: slots.length });
  const org = await orgName();
  await sendMail(app.candidate.email, `Choose a time for your interview: ${app.job.title} at ${org}`, [
    `Dear ${app.candidate.name},`, "", `We would like to interview you for ${app.job.title}. Please choose the time that suits you best:`, `${await publicPortalBase()}/jobs/me`, "",
    "These are the times on offer (Dhaka time):", ...slots.map((s) => `- ${dhakaLocal(s).replace("T", " ")}`), "", "Kind regards,", `The hiring team at ${org}`,
  ].join("\n")).catch(() => null);
  return { ok: true };
}

export async function cancelSlots(requestId: string): Promise<void> {
  await requireRole("ADMIN", "SUPER_ADMIN");
  await db.interviewSlotRequest.updateMany({ where: { id: requestId, state: "OPEN" }, data: { state: "CANCELLED" } });
}

/** For the application page: the latest request and what became of it. */
export async function slotStatus(applicationId: string): Promise<SlotRequestView | null> {
  await requireRole("ADMIN", "SUPER_ADMIN");
  const r = await db.interviewSlotRequest.findFirst({ where: { applicationId, state: { in: ["OPEN", "BOOKED"] } }, orderBy: { createdAt: "desc" } });
  if (!r) return null;
  const [people, iv] = await Promise.all([db.user.findMany({ where: { id: { in: r.interviewerIds } }, select: { name: true } }), r.interviewId ? db.interview.findUnique({ where: { id: r.interviewId }, select: { scheduledAt: true } }) : null]);
  return { id: r.id, slots: r.slots.map((s) => s.toISOString()), mode: r.mode, interviewerNames: people.map((p) => p.name), state: r.state, chosenAt: r.chosenAt?.toISOString() ?? null, interviewAt: iv?.scheduledAt.toISOString() ?? null };
}

export type CandidateSlots = { requestId: string; applicationId: string; jobTitle: string; mode: string; slots: string[] };

/** The candidate's own open requests, minus times that have passed or that an interviewer has since been booked for. */
export async function slotsForCandidate(candidateId: string): Promise<CandidateSlots[]> {
  const rows = await db.interviewSlotRequest.findMany({ where: { state: "OPEN", application: { candidateId, stage: { notIn: ["REJECTED", "HIRED"] } } }, include: { application: { select: { job: { select: { title: true } } } } }, orderBy: { createdAt: "desc" }, take: 10 });
  const out: CandidateSlots[] = [];
  for (const r of rows) {
    const free: string[] = [];
    for (const s of r.slots) if (s.getTime() > Date.now() + 3_600_000 && !(await busy(r.interviewerIds, s))) free.push(s.toISOString());
    if (free.length) out.push({ requestId: r.id, applicationId: r.applicationId, jobTitle: r.application.job.title, mode: r.mode, slots: free });
  }
  return out;
}

export async function chooseSlot(candidateId: string, requestId: string, slotIso: string): Promise<{ ok: true; at: string } | { ok: false; error: string }> {
  const r = await db.interviewSlotRequest.findUnique({ where: { id: requestId }, include: { application: { select: { candidateId: true } } } });
  if (!r || r.application.candidateId !== candidateId) return { ok: false, error: "That request was not found." };
  if (r.state !== "OPEN") return { ok: false, error: "A time has already been chosen, or the request was withdrawn." };
  const at = r.slots.find((s) => s.toISOString() === slotIso);
  if (!at) return { ok: false, error: "That time is not on offer." };
  if (at.getTime() <= Date.now() + 3_600_000) return { ok: false, error: "That time is too close or has passed. Choose another." };
  if (await busy(r.interviewerIds, at)) return { ok: false, error: "Sorry, that time was just taken. Choose another." };
  // Only one choice wins, even if the candidate double-clicks.
  const claimed = await db.interviewSlotRequest.updateMany({ where: { id: requestId, state: "OPEN" }, data: { state: "BOOKED", chosenAt: new Date() } });
  if (claimed.count !== 1) return { ok: false, error: "A time has already been chosen." };
  const booked = await scheduleInterviewWith({ store: prismaInterviewStore, emit: async () => null }, { id: r.requestedById }, {
    applicationId: r.applicationId, when: dhakaLocal(at), interviewerIds: r.interviewerIds, mode: r.mode as "video", ...(r.meetingDetails ? { meetingDetails: r.meetingDetails } : {}), requestId: randomUUID(),
  });
  if (!booked.ok) { await db.interviewSlotRequest.updateMany({ where: { id: requestId }, data: { state: "OPEN", chosenAt: null } }); return { ok: false, error: booked.error }; }
  await db.interviewSlotRequest.update({ where: { id: requestId }, data: { interviewId: booked.id } });
  const { sendInterviewEmail } = await import("./mail");
  await sendInterviewEmail(booked.id).catch(() => null);
  await emit(null, "interview.slot_chosen", "Application", r.applicationId, { requestId, interviewId: booked.id, requestedById: r.requestedById, at: at.toISOString() });
  return { ok: true, at: at.toISOString() };
}

export type CandidateInterview = { applicationId: string; at: string; mode: string; meetingDetails: string | null };

/** Upcoming interviews booked for this candidate, so the page can say when. */
export async function interviewsForCandidate(candidateId: string): Promise<CandidateInterview[]> {
  const rows = await db.interview.findMany({ where: { scheduledAt: { gt: new Date(Date.now() - 3_600_000) }, application: { candidateId, stage: { notIn: ["REJECTED", "HIRED"] } } }, orderBy: { scheduledAt: "asc" }, take: 10, select: { applicationId: true, scheduledAt: true, mode: true, meetingDetails: true } });
  return rows.map((r) => ({ applicationId: r.applicationId, at: r.scheduledAt.toISOString(), mode: r.mode, meetingDetails: r.meetingDetails }));
}
