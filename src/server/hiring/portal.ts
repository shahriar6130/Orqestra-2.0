// Candidate portal (M16, FR-M16-01 to -05). Owner: Person C.
// Access is by magic link only: a LoginToken of kind PORTAL bound to one application, 32 random bytes, SHA-256 stored,
// valid 7 days and reusable until it expires. Everything a token can reach is looked up through that token's
// applicationId, so one candidate's link can never read another application.
// The candidate sees the job title, the stage in plain words and the date of the last change, never evidence,
// scores, scorecards or notes.
import { siteBase } from "@/lib/site-hosts";
import { db } from "@/server/db";
import { hashToken, newToken } from "@/server/auth-tokens";
import { exportApplicationData, startAnonymisation } from "@/server/rights";
import type { Stage } from "./stages";
import { emitHiring } from "./pipeline";
import { WITHDRAWAL_GRACE_DAYS } from "@/lib/retention";

export const PORTAL_KIND = "PORTAL";
export const PORTAL_DAYS = 7;
/** The approved OQ-08 withdrawal grace period. */
export const WITHDRAW_GRACE_DAYS = WITHDRAWAL_GRACE_DAYS;
export const WITHDRAWN_REASON = "withdrawn_by_candidate";

// ---- plain words (FR-M16-02) ----

export const PORTAL_STEPS = ["Received", "Being reviewed", "Interview", "Offer", "Closed"] as const;
export type PortalStep = (typeof PORTAL_STEPS)[number];

export function plainStage(stage: Stage): PortalStep {
  switch (stage) {
    case "APPLIED": return "Received";
    case "SCREEN": return "Being reviewed";
    case "INTERVIEW": return "Interview";
    case "OFFER": return "Offer";
    default: return "Closed";
  }
}

/** What happens next, in words a candidate can act on. No reasons, scores or names of reviewers. */
export function nextStep(stage: Stage, withdrawn: boolean): string {
  if (withdrawn) return "You withdrew this application. We will remove your personal details after a short waiting period.";
  switch (stage) {
    case "APPLIED": return "We have your application. A recruiter will read it soon.";
    case "SCREEN": return "A recruiter is reviewing your application. If it is a good match, we will invite you to an interview.";
    case "INTERVIEW": return "We would like to talk with you. Watch your email for the interview time.";
    case "OFFER": return "We are preparing an offer. We will contact you by email.";
    case "HIRED": return "You accepted our offer. HR will contact you about your first day.";
    case "REJECTED": return "This application is closed. Thank you for your interest, and you are welcome to apply for other roles.";
  }
}

export type TimelineItem = { label: PortalStep; status: "done" | "current" | "todo" };

/** A closed (rejected or withdrawn) application shows only Received and Closed: we do not claim steps it never reached. */
export function timeline(stage: Stage): TimelineItem[] {
  if (stage === "REJECTED") return [{ label: "Received", status: "done" }, { label: "Closed", status: "current" }];
  const at = PORTAL_STEPS.indexOf(plainStage(stage));
  return PORTAL_STEPS.map((label, i) => ({ label, status: i < at ? "done" : i === at ? "current" : "todo" }));
}

/** The only fields a portal page may carry. Kept as an explicit list so a test can check it. */
export const PORTAL_FIELDS = ["jobTitle", "organisation", "step", "nextStep", "nextKey", "lastChange", "timeline", "withdrawn", "canWithdraw", "candidateName", "appointments"] as const;
export type PortalView = {
  jobTitle: string;
  organisation: string;
  candidateName: string;
  step: PortalStep;
  nextStep: string;
  /** Message key for nextStep in the page language: portal.next.<STAGE> or portal.next.WITHDRAWN. */
  nextKey: string;
  lastChange: Date;
  timeline: TimelineItem[];
  withdrawn: boolean;
  canWithdraw: boolean;
  appointments: { scheduledAt: Date; mode: string; meetingDetails: string | null }[];
};

export function toPortalView(a: { stage: Stage; stageChangedAt: Date; rejectionReason: string | null; jobTitle: string; candidateName: string; organisation: string; appointments?: PortalView["appointments"] }): PortalView {
  const withdrawn = a.stage === "REJECTED" && a.rejectionReason === WITHDRAWN_REASON;
  return {
    jobTitle: a.jobTitle,
    organisation: a.organisation,
    candidateName: a.candidateName,
    step: plainStage(a.stage),
    nextStep: nextStep(a.stage, withdrawn),
    nextKey: `portal.next.${withdrawn ? "WITHDRAWN" : a.stage}`,
    lastChange: a.stageChangedAt,
    timeline: timeline(a.stage),
    withdrawn,
    canWithdraw: a.stage !== "REJECTED" && a.stage !== "HIRED",
    appointments: a.stage === "INTERVIEW" ? a.appointments ?? [] : [],
  };
}

// ---- tokens ----

export type PortalTokenRow = { kind: string; applicationId: string | null; expiresAt: Date };

/** Pure: the application a token row opens, or why it opens nothing. */
export function checkPortalToken(row: PortalTokenRow | null, now = new Date()): { ok: true; applicationId: string } | { ok: false; reason: "invalid" | "expired" } {
  if (!row || row.kind !== PORTAL_KIND || !row.applicationId) return { ok: false, reason: "invalid" };
  if (row.expiresAt <= now) return { ok: false, reason: "expired" };
  return { ok: true, applicationId: row.applicationId };
}

function baseUrl(): string {
  return siteBase("public"); // candidates open this from an email, so it is the public address
}

/** A new 7-day link for one application. Only the hash is stored; the raw value lives in the link. */
export async function createPortalLink(applicationId: string, now = new Date()): Promise<string> {
  const t = newToken();
  await db.loginToken.create({
    data: { kind: PORTAL_KIND, applicationId, tokenHash: t.hash, expiresAt: new Date(now.getTime() + PORTAL_DAYS * 86_400_000) },
  });
  return `${baseUrl()}/portal/${t.raw}`;
}

/** Raw token from the URL to an application id. Malformed tokens are refused before any lookup. */
export async function resolvePortalToken(raw: string): Promise<ReturnType<typeof checkPortalToken>> {
  if (!/^[A-Za-z0-9_-]{40,64}$/.test(raw)) return { ok: false, reason: "invalid" };
  const row = await db.loginToken.findUnique({ where: { tokenHash: hashToken(raw) }, select: { kind: true, applicationId: true, expiresAt: true } });
  return checkPortalToken(row);
}

export async function getPortalView(raw: string): Promise<{ ok: true; view: PortalView } | { ok: false; reason: "invalid" | "expired" }> {
  const t = await resolvePortalToken(raw);
  if (!t.ok) return t;
  const [a, org] = await Promise.all([
    db.application.findUnique({
      where: { id: t.applicationId },
      select: { stage: true, stageChangedAt: true, rejectionReason: true, job: { select: { title: true } }, candidate: { select: { name: true } }, interviews: { where: { scheduledAt: { gte: new Date() } }, orderBy: { scheduledAt: "asc" }, select: { scheduledAt: true, mode: true, meetingDetails: true } } },
    }),
    db.organisation.findFirst({ select: { name: true } }),
  ]);
  if (!a) return { ok: false, reason: "invalid" };
  return {
    ok: true,
    view: toPortalView({
      stage: a.stage as Stage, stageChangedAt: a.stageChangedAt, rejectionReason: a.rejectionReason,
      jobTitle: a.job.title, candidateName: a.candidate.name, organisation: org?.name ?? "Orqestra",
      appointments: a.interviews,
    }),
  };
}

// ---- withdraw (FR-M16-03) ----

export type WithdrawStore = {
  application(id: string): Promise<{ id: string; stage: Stage } | null>;
  /** Stage to REJECTED with the withdrawn reason, and every open consent withdrawn, in one transaction. */
  withdraw(id: string, from: Stage, at: Date): Promise<boolean>;
};
export type WithdrawResult = { ok: true } | { ok: false; error: string };
export const WITHDRAW_MSG = {
  closed: "This application is already closed.",
  stale: "Something changed while you were deciding. Reload the page and try again.",
} as const;

export async function withdrawWith(deps: { store: WithdrawStore; emit: typeof emitHiring; now?: () => Date }, applicationId: string): Promise<WithdrawResult> {
  const app = await deps.store.application(applicationId);
  if (!app || app.stage === "REJECTED" || app.stage === "HIRED") return { ok: false, error: WITHDRAW_MSG.closed };
  const at = (deps.now ?? (() => new Date()))();
  if (!(await deps.store.withdraw(app.id, app.stage, at))) return { ok: false, error: WITHDRAW_MSG.stale };
  await deps.emit(null, "application.stage_changed", "Application", app.id, { from: app.stage, to: "REJECTED", reason: WITHDRAWN_REASON });
  await deps.emit(null, "consent.withdrawn", "Application", app.id, { by: "candidate", anonymiseAfterDays: WITHDRAW_GRACE_DAYS });
  return { ok: true };
}

export const prismaWithdrawStore: WithdrawStore = {
  application: (id) => db.application.findUnique({ where: { id }, select: { id: true, stage: true } }) as Promise<{ id: string; stage: Stage } | null>,
  withdraw: (id, from, at) =>
    db.$transaction(async (tx) => {
      const application = await tx.application.findUnique({ where: { id }, select: { candidateId: true } });
      if (!application) return false;
      await tx.$queryRaw`SELECT id FROM "Candidate" WHERE id = ${application.candidateId} FOR UPDATE`;
      const r = await tx.application.updateMany({ where: { id, stage: from }, data: { stage: "REJECTED", stageChangedAt: at, rejectionReason: WITHDRAWN_REASON } });
      if (r.count !== 1) return false;
      await tx.consentRecord.updateMany({ where: { applicationId: id, withdrawnAt: null }, data: { withdrawnAt: at } });
      return true;
    }),
};

export async function withdrawByToken(raw: string): Promise<WithdrawResult | { ok: false; error: string }> {
  const t = await resolvePortalToken(raw);
  if (!t.ok) return { ok: false, error: "This link is not valid any more. Ask the recruiter for a new one." };
  return withdrawWith({ store: prismaWithdrawStore, emit: emitHiring }, t.applicationId);
}

// ---- anonymise after the grace period ----

export function graceCutoff(now: Date): Date {
  return new Date(now.getTime() - WITHDRAW_GRACE_DAYS * 86_400_000);
}

/**
 * Calls A's startAnonymisation for every application withdrawn by its candidate more than the grace period ago.
 * For the daily retention job. A failure on one application does not stop the rest.
 */
export async function anonymiseWithdrawnWith(
  deps: { due(cutoff: Date): Promise<string[]>; anonymise(id: string): Promise<void> },
  now = new Date(),
): Promise<{ anonymised: string[]; failed: string[] }> {
  const anonymised: string[] = [];
  const failed: string[] = [];
  for (const id of await deps.due(graceCutoff(now))) {
    try {
      await deps.anonymise(id);
      anonymised.push(id);
    } catch {
      failed.push(id);
    }
  }
  return { anonymised, failed };
}

export async function anonymiseWithdrawn(now = new Date()) {
  return anonymiseWithdrawnWith(
    {
      due: async (cutoff) =>
        (
          await db.application.findMany({
            where: { stage: "REJECTED", rejectionReason: WITHDRAWN_REASON, consents: { some: { withdrawnAt: { lte: cutoff } } } },
            select: { id: true },
          })
        ).map((a) => a.id),
      anonymise: async (id) => { await startAnonymisation(id); },
    },
    now,
  );
}

// ---- copy of my data (FR-M16-03, FR-M17-01) ----

/** A valid portal token authorizes only its own application's full export. */
export async function exportByToken(raw: string): Promise<{ ok: true; data: unknown } | { ok: false; error: string }> {
  const t = await resolvePortalToken(raw);
  if (!t.ok) return { ok: false, error: "This link is not valid any more. Ask the recruiter for a new one." };
  return { ok: true, data: await exportApplicationData(t.applicationId, { system: true }) };
}
