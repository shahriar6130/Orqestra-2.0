// Pipeline (M14, FR-M14-01, -05). Owner: Person C.
// Six fixed stages. A move goes one step forward, one step back, or to REJECTED (with a reason) from any open step.
// The board's order is the recruiter's choice; AI output never sorts or ranks candidates.
import { summarisePipeline } from "@/lib/pipeline-overview";
import { db } from "@/server/db";
import { emit, EVENT_VERBS, type EventVerb } from "@/server/events";
import { requireRole, type SessionUser } from "@/server/guard";
import { coverage, coverageText, parseEvidenceItems } from "./evidence-status";
import { STAGES, type Stage } from "./stages";

export const FLOW: Stage[] = ["APPLIED", "SCREEN", "INTERVIEW", "OFFER", "HIRED"];
export const MAX_REASON = 500;
export const MOVE_ROLES = ["ADMIN", "SUPER_ADMIN"] as const;
export const BOARD_ROLES = ["ADMIN", "SUPER_ADMIN"] as const;

export const PIPE_MSG = {
  badStage: "Choose one of the six stages.",
  same: "The application is already in this stage.",
  skip: "Move one step at a time. Skipping a stage is not allowed.",
  rejected: "A rejected application stays rejected. Add a new application if the person applies again.",
  reason: "Give a reason for the rejection.",
  reasonLong: `Keep the reason under ${MAX_REASON} characters.`,
  notFound: "This application could not be found.",
  stale: "Someone else moved this application. Reload the page and try again.",
} as const;

export type MoveCheck = { ok: true; reason: string | null } | { ok: false; error: string };

/** The move rules, with no database. */
export function checkMove(from: Stage, to: string, reason?: string | null): MoveCheck {
  if (!(STAGES as readonly string[]).includes(to)) return { ok: false, error: PIPE_MSG.badStage };
  if (from === to) return { ok: false, error: PIPE_MSG.same };
  if (from === "REJECTED") return { ok: false, error: PIPE_MSG.rejected };
  if (to === "REJECTED") {
    const r = (reason ?? "").trim();
    if (r.length < 3) return { ok: false, error: PIPE_MSG.reason };
    if (r.length > MAX_REASON) return { ok: false, error: PIPE_MSG.reasonLong };
    return { ok: true, reason: r };
  }
  const step = FLOW.indexOf(to as Stage) - FLOW.indexOf(from);
  if (step !== 1 && step !== -1) return { ok: false, error: PIPE_MSG.skip };
  return { ok: true, reason: null };
}

/** The stages a card's dropdown offers from `from`. */
export function allowedMoves(from: Stage): Stage[] {
  if (from === "REJECTED") return [];
  const i = FLOW.indexOf(from);
  return [FLOW[i - 1], FLOW[i + 1], "REJECTED" as Stage].filter((s): s is Stage => Boolean(s));
}

/** Emits only verbs that events.ts knows. New hiring verbs (A's file) start working once A adds them. */
export async function emitHiring(actorId: string | null, verb: string, subjectType: string, subjectId: string, meta?: Record<string, unknown>) {
  if (!(EVENT_VERBS as readonly string[]).includes(verb)) return null;
  return emit(actorId, verb as EventVerb, subjectType, subjectId, meta).catch(() => null);
}

export type MoveStore = {
  find(id: string): Promise<{ id: string; stage: Stage } | null>;
  /** Changes the stage only if it is still `from`. Returns false when someone else moved it first. */
  update(id: string, from: Stage, to: Stage, reason: string | null, at: Date): Promise<boolean>;
};

export type MoveResult = { ok: true; stage: Stage; warning?: string } | { ok: false; error: string };

export async function moveStageWith(
  deps: { store: MoveStore; emit: typeof emitHiring; now?: () => Date },
  actor: Pick<SessionUser, "id">,
  applicationId: string,
  to: string,
  reason?: string | null,
): Promise<MoveResult> {
  const app = await deps.store.find(applicationId);
  if (!app) return { ok: false, error: PIPE_MSG.notFound };
  const check = checkMove(app.stage, to, reason);
  if (!check.ok) return check;
  const next = to as Stage;
  const moved = await deps.store.update(app.id, app.stage, next, check.reason, (deps.now ?? (() => new Date()))());
  if (!moved) return { ok: false, error: PIPE_MSG.stale };
  await deps.emit(actor.id, "application.stage_changed", "Application", app.id, { from: app.stage, to: next, ...(check.reason ? { reason: check.reason } : {}) });
  return { ok: true, stage: next };
}

export const prismaMoveStore: MoveStore = {
  find: (id) => db.application.findUnique({ where: { id }, select: { id: true, stage: true } }) as Promise<{ id: string; stage: Stage } | null>,
  update: async (id, from, to, reason, at) => {
    const r = await db.application.updateMany({
      where: { id, stage: from },
      data: { stage: to, stageChangedAt: at, rejectionReason: to === "REJECTED" ? reason : null },
    });
    return r.count === 1;
  },
};

/** Recruiter, Admin and Owner. */
export async function moveStage(applicationId: string, stage: string, reason?: string | null): Promise<MoveResult> {
  const user = await requireRole(...MOVE_ROLES);
  const r = await moveStageWith({ store: prismaMoveStore, emit: emitHiring }, user, applicationId, stage, reason);
  if (r.ok) {
    // Candidate email with a fresh portal link (FR-M16-05). Imported here to keep pipeline free of mail at load time.
    const { sendStageEmail } = await import("./mail");
    const mail = await sendStageEmail(applicationId, r.stage, reason);
    if (!mail.sent) return { ...r, warning: "Stage changed, but the candidate email was not sent. Contact the candidate separately." };
  }
  return r;
}

// ---- board ----

export const SORTS = ["applied", "name", "days"] as const;
export type SortKey = (typeof SORTS)[number];
export const SORT_LABEL: Record<SortKey, string> = { applied: "Date applied", name: "Name", days: "Days in stage" };

export function sortKeyOf(v: unknown): SortKey {
  return (SORTS as readonly string[]).includes(v as string) ? (v as SortKey) : "applied";
}

export function daysInStage(since: Date, now: Date): number {
  return Math.max(0, Math.floor((now.getTime() - since.getTime()) / 86_400_000));
}

export type BoardCard = {
  id: string;
  name: string;
  appliedAt: Date;
  stage: Stage;
  days: number;
  /** "4 of 6 sourced", or null before the first evidence check. Never a percentage. */
  coverage: string | null;
  rejectionReason: string | null;
  /** Set on the all-jobs pipeline (issue #25) so each card says which job it belongs to. */
  jobId?: string;
  jobTitle?: string;
};

/** Recruiter-chosen order. Ties break on name, then id, so the order is stable. */
export function sortCards(cards: BoardCard[], key: SortKey): BoardCard[] {
  const byName = (a: BoardCard, b: BoardCard) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id);
  const cmp: Record<SortKey, (a: BoardCard, b: BoardCard) => number> = {
    applied: (a, b) => b.appliedAt.getTime() - a.appliedAt.getTime() || byName(a, b),
    name: byName,
    days: (a, b) => b.days - a.days || byName(a, b),
  };
  return [...cards].sort(cmp[key]);
}

export function groupByStage(cards: BoardCard[]): Record<Stage, BoardCard[]> {
  const out = Object.fromEntries(STAGES.map((s) => [s, [] as BoardCard[]])) as Record<Stage, BoardCard[]>;
  for (const c of cards) out[c.stage].push(c);
  return out;
}

/** One job's board, or with jobId null every job's applications on one board (issue #25). */
export async function getBoard(jobId: string | null, sort: SortKey, now = new Date()) {
  await requireRole(...BOARD_ROLES);
  const apps = await db.application.findMany({
    where: jobId ? { jobId } : {},
    select: {
      id: true, stage: true, stageChangedAt: true, createdAt: true, rejectionReason: true,
      candidate: { select: { name: true } },
      job: { select: { id: true, title: true } },
      evaluations: { orderBy: { createdAt: "desc" }, take: 1, select: { criteria: true } },
    },
  });
  const cards: BoardCard[] = apps.map((a) => {
    const ev = a.evaluations[0];
    return {
      id: a.id,
      name: a.candidate.name,
      appliedAt: a.createdAt,
      stage: a.stage as Stage,
      days: daysInStage(a.stageChangedAt, now),
      coverage: ev ? coverageText(coverage(parseEvidenceItems(ev.criteria))) : null,
      rejectionReason: a.rejectionReason,
      ...(jobId ? {} : { jobId: a.job.id, jobTitle: a.job.title }),
    };
  });
  return groupByStage(sortCards(cards, sort));
}

/** Headline numbers, attention list and upcoming interviews for the Pipeline page (issues #39, #48). */
export async function getPipelineOverview(jobId: string | null, now = new Date()) {
  await requireRole(...BOARD_ROLES);
  const where = jobId ? { jobId } : {};
  const [apps, interviews, offers] = await Promise.all([
    db.application.findMany({ where, select: { id: true, stage: true, stageChangedAt: true, createdAt: true, candidate: { select: { name: true } }, job: { select: { id: true, title: true } } } }),
    db.interview.findMany({ where: { application: where, scheduledAt: { gte: now, lte: new Date(now.getTime() + 14 * 86_400_000) } }, orderBy: { scheduledAt: "asc" }, select: { id: true, applicationId: true, scheduledAt: true, mode: true, application: { select: { candidate: { select: { name: true } }, job: { select: { title: true } } } } } }),
    db.offer.findMany({ where: { application: where }, select: { applicationId: true, state: true } }),
  ]);
  return summarisePipeline(
    apps.map((a) => ({ id: a.id, name: a.candidate.name, jobId: a.job.id, jobTitle: a.job.title, stage: a.stage as Stage, stageChangedAt: a.stageChangedAt.toISOString(), createdAt: a.createdAt.toISOString() })),
    interviews.map((i) => ({ id: i.id, applicationId: i.applicationId, name: i.application.candidate.name, jobTitle: i.application.job.title, scheduledAt: i.scheduledAt.toISOString(), mode: i.mode })),
    offers.map((o) => ({ applicationId: o.applicationId, state: o.state })),
    now,
  );
}
