// Data rights and retention (M17, FR-M17-01 to 04). Owner: Person A.
// Rules are in rights-core.ts and src/lib/retention.ts; this file connects them to Prisma and storage.
// Public functions need a signed-in Owner/Admin (data.manage) OR { system: true }, which only the cron route
// and the candidate portal pass. The *Internal functions have no guard and are used inside this file only.
import { Prisma } from "@prisma/client";
import path from "node:path";
import { rolesFor } from "@/lib/roles";
import { decideRetention, isAnonymisedEmail, RETENTION_MONTHS, type DueReason, type RetentionApplication } from "@/lib/retention";
import { db } from "@/server/db";
import { emit } from "@/server/events";
import { requireRole } from "@/server/guard";
import { delBlob } from "@/server/blobstore";
import { purgeExpiredExitCases } from "@/server/hr/exit-retention";
import {
  anonymiseWithStore, buildExportBundle, FileDeletionPending, runRetentionWithStore,
  type AnonymisationPlan, type AnonymisationResult, type AnonymisationStore, type ExportBundle, type ExportSource, type RetentionStore, type RetentionSummary,
} from "@/server/rights-core";

export type { AnonymisationResult, ExportBundle, RetentionSummary };

/** { system: true } skips the role check. Only server code (cron route, candidate portal) may pass it. */
export type RightsOptions = { system?: boolean };
export type AnonymiseTarget = string | { applicationId: string } | { candidateId: string };

async function actor(options?: RightsOptions): Promise<string | null> {
  if (options?.system === true) return null;
  return (await requireRole(...rolesFor("data.manage"))).id;
}

// ---------- Storage ----------

async function deleteStoredFile(key: string): Promise<void> {
  const safe = path.normalize(key);
  if (path.isAbsolute(safe) || safe.startsWith("..")) throw new Error("Invalid pending file key");
  await delBlob(safe); // a file that is already gone is not an error
}

async function deletePendingFiles(candidateId: string): Promise<number> {
  const pending = await db.pendingFileDeletion.findMany({ where: { candidateId } });
  let deleted = 0;
  let failed = false;
  for (const item of pending) {
    try {
      await deleteStoredFile(item.storageKey);
      await db.pendingFileDeletion.deleteMany({ where: { id: item.id } });
      deleted++;
    } catch {
      failed = true;
    }
  }
  if (failed) throw new Error("Some candidate files could not be removed; deletion remains queued");
  return deleted;
}

// ---------- Export ----------

const appInclude = {
  job: { select: { title: true } },
  documents: { orderBy: { createdAt: "asc" as const } },
  consents: { orderBy: { grantedAt: "asc" as const } },
  evaluations: { orderBy: { createdAt: "asc" as const } },
  scorecards: { orderBy: { createdAt: "asc" as const } },
  interviews: { orderBy: { scheduledAt: "asc" as const } },
  offer: true,
};

async function loadExportSource(candidateId: string, onlyApplicationId?: string): Promise<ExportSource | null> {
  const candidate = await db.candidate.findUnique({ where: { id: candidateId } });
  if (!candidate) return null;
  const apps = await db.application.findMany({
    where: { candidateId, ...(onlyApplicationId ? { id: onlyApplicationId } : {}) },
    include: appInclude,
    orderBy: { createdAt: "asc" },
  });
  const events = await db.event.findMany({
    where: { subjectType: "Application", subjectId: { in: apps.map((a) => a.id) } },
    orderBy: { at: "asc" },
  });
  return {
    candidate,
    applications: apps.map((a) => ({
      ...a,
      jobTitle: a.job?.title ?? null,
      offer: a.offer ? { ...a.offer, amount: a.offer.amount === null ? null : a.offer.amount.toString() } : null,
    })),
    events,
  };
}

/** JSON copy of everything held about the candidate for one application (FR-M17-01). */
export async function exportApplicationData(applicationId: string, options?: RightsOptions): Promise<ExportBundle> {
  const actorId = await actor(options);
  const app = await db.application.findUnique({ where: { id: applicationId }, select: { candidateId: true } });
  if (!app) throw new Error("Application not found");
  const source = await loadExportSource(app.candidateId, applicationId);
  if (!source) throw new Error("Candidate not found");
  await emit(actorId, "data.exported", "Application", applicationId, { scope: "application" });
  return buildExportBundle(source, "application", new Date());
}

/** JSON copy of everything held about a candidate across all their applications. */
export async function exportCandidateData(candidateId: string, options?: RightsOptions): Promise<ExportBundle> {
  const actorId = await actor(options);
  const source = await loadExportSource(candidateId);
  if (!source) throw new Error("Candidate not found");
  await emit(actorId, "data.exported", "Candidate", candidateId, { scope: "candidate", applications: source.applications.length });
  return buildExportBundle(source, "candidate", new Date());
}

// ---------- Anonymisation ----------

function dbAnonymisationStore(reason: string): AnonymisationStore {
  return {
    snapshot: async (candidateId) => {
      const c = await db.candidate.findUnique({
        where: { id: candidateId },
        select: {
          id: true, email: true, name: true, phone: true,
          applications: {
            select: {
              id: true, rejectionReason: true,
              documents: { select: { id: true, storageKey: true } },
              evaluations: { select: { id: true, criteria: true } },
              scorecards: { select: { id: true } },
              interviews: { select: { id: true } },
              offer: { select: { id: true } },
            },
          },
        },
      });
      if (!c) return null;
      return {
        candidate: { id: c.id, email: c.email, name: c.name, phone: c.phone },
        applications: c.applications.map((a) => ({ id: a.id, rejectionReason: a.rejectionReason })),
        documents: c.applications.flatMap((a) => a.documents),
        evaluations: c.applications.flatMap((a) => a.evaluations),
        scorecardIds: c.applications.flatMap((a) => a.scorecards.map((s) => s.id)),
        interviewIds: c.applications.flatMap((a) => a.interviews.map((i) => i.id)),
        offerIds: c.applications.flatMap((a) => (a.offer ? [a.offer.id] : [])),
      };
    },
    apply: async (p: AnonymisationPlan) => {
      return db.$transaction(async (tx) => {
        const locked = await tx.$queryRaw<{ email: string }[]>`SELECT email FROM "Candidate" WHERE id = ${p.candidateId} FOR UPDATE`;
        if (!locked[0] || isAnonymisedEmail(locked[0].email)) return false;
        if (reason === "consent_withdrawn" || reason === "retention_expired") {
          const rows = await tx.application.findMany({
            where: { candidateId: p.candidateId },
            select: { id: true, candidateId: true, stage: true, stageChangedAt: true, rejectionReason: true, consents: { select: { withdrawnAt: true } } },
          });
          const applications = rows.map((row) => toRetentionApplication(row, locked[0].email));
          if (decideRetention(applications, new Date()).due.length === 0) return false;
        }
        for (const storageKey of p.fileKeys) {
          await tx.pendingFileDeletion.upsert({
            where: { candidateId_storageKey: { candidateId: p.candidateId, storageKey } },
            create: { candidateId: p.candidateId, storageKey }, update: {},
          });
        }
        await tx.documentChunk.deleteMany({ where: { applicationId: { in: p.applicationIds } } });
        await tx.document.updateMany({ where: { id: { in: p.documentIds } }, data: { text: null, storageKey: "", filename: "removed" } });
        for (const r of p.applicationReasons) await tx.application.update({ where: { id: r.id }, data: { rejectionReason: r.rejectionReason } });
        for (const e of p.evaluations) {
          await tx.aiEvaluation.update({
            where: { id: e.id },
            data: { summary: e.summary, strengths: e.strengths as never, concerns: e.concerns as never, questions: e.questions as never, criteria: e.criteria as never },
          });
        }
        await tx.scorecard.updateMany({ where: { id: { in: p.scorecardIds } }, data: { notes: null } });
        await tx.interview.updateMany({ where: { id: { in: p.interviewIds } }, data: { notes: null, meetingDetails: null } });
        await tx.offer.updateMany({ where: { id: { in: p.offerIds } }, data: { amount: null } });
        // The /jobs account and the written AI interview are personal data too: remove them with the rest.
        await tx.aiInterviewTurn.deleteMany({ where: { interview: { applicationId: { in: p.applicationIds } } } });
        await tx.aiInterview.updateMany({ where: { applicationId: { in: p.applicationIds } }, data: { assessment: Prisma.DbNull } });
        await tx.candidateSession.deleteMany({ where: { candidateId: p.candidateId } });
        await tx.candidate.update({ where: { id: p.candidateId }, data: { passwordHash: null, emailVerifiedAt: null, lastSignedInAt: null } });
        // Last: once the email is a placeholder the candidate counts as anonymised.
        await tx.candidate.update({ where: { id: p.candidateId }, data: p.candidate });
        return true;
      });
    },
    deletePending: deletePendingFiles,
  };
}

async function candidateIdOf(target: AnonymiseTarget): Promise<string | null> {
  if (typeof target === "object" && "candidateId" in target) return target.candidateId;
  const applicationId = typeof target === "string" ? target : target.applicationId;
  const app = await db.application.findUnique({ where: { id: applicationId }, select: { candidateId: true } });
  if (app) return app.candidateId;
  // A bare string may also be a candidate id.
  return typeof target === "string" && (await db.candidate.findUnique({ where: { id: target }, select: { id: true } })) ? target : null;
}

/** Irreversible and idempotent. Anonymises the candidate as a whole: all their applications, documents and evaluations. */
async function anonymiseCandidateInternal(candidateId: string, actorId: string | null, reason: string): Promise<AnonymisationResult | null> {
  let result: AnonymisationResult | null;
  try {
    result = await anonymiseWithStore(dbAnonymisationStore(reason), candidateId);
  } catch (error) {
    if (error instanceof FileDeletionPending) {
      await emit(actorId, "data.anonymised", "Candidate", candidateId, {
        reason, applications: error.applications, documents: error.documents, filesPending: true,
      });
    }
    throw error;
  }
  if (result && !result.alreadyAnonymised) {
    await emit(actorId, "data.anonymised", "Candidate", candidateId, {
      reason, applications: result.applications, documents: result.documents, filesDeleted: result.filesDeleted,
    });
  }
  return result;
}

/**
 * FR-M17-02. Accepts an application id or candidate id (string, or { applicationId } / { candidateId }).
 * Replaces name, email and phone, deletes resume files, document text and chunks, wipes evaluation text and
 * free-text notes; keeps stage, stageChangedAt, counts and events.
 */
export async function startAnonymisation(target: AnonymiseTarget, options?: RightsOptions): Promise<AnonymisationResult> {
  const actorId = await actor(options);
  const candidateId = await candidateIdOf(target);
  if (!candidateId) throw new Error("Application or candidate not found");
  const result = await anonymiseCandidateInternal(candidateId, actorId, actorId ? "admin_request" : "system_request");
  if (!result) throw new Error("Candidate not found");
  return result;
}

// ---------- Consent withdrawal ----------

/** FR-M17-04. Records withdrawal; scheduled retention applies the grace period. */
export async function withdrawConsent(applicationId: string, options?: RightsOptions): Promise<{ withdrawn: number; anonymisation: null }> {
  const actorId = await actor(options);
  const app = await db.application.findUnique({ where: { id: applicationId }, select: { candidateId: true } });
  if (!app) throw new Error("Application not found");
  const { count } = await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Candidate" WHERE id = ${app.candidateId} FOR UPDATE`;
    return tx.consentRecord.updateMany({ where: { applicationId, withdrawnAt: null }, data: { withdrawnAt: new Date() } });
  });
  if (count > 0) await emit(actorId, "consent.withdrawn", "Application", applicationId, { records: count });
  return { withdrawn: count, anonymisation: null };
}

// ---------- Retention ----------

function toRetentionApplication(r: { id: string; candidateId: string; stage: string; stageChangedAt: Date; rejectionReason: string | null; consents: { withdrawnAt: Date | null }[] }, candidateEmail: string): RetentionApplication {
  const timestamps = r.consents.flatMap((c) => c.withdrawnAt ? [c.withdrawnAt] : []);
  if (r.stage === "REJECTED" && r.rejectionReason === "withdrawn_by_candidate") timestamps.push(r.stageChangedAt);
  const withdrawnAt = timestamps.length ? new Date(Math.max(...timestamps.map((d) => d.getTime()))) : null;
  return { applicationId: r.id, candidateId: r.candidateId, candidateEmail, stage: r.stage, stageChangedAt: r.stageChangedAt, withdrawnAt };
}

async function runRetentionInternal(actorId: string | null): Promise<RetentionSummary> {
  await db.authSession.deleteMany({ where: { expiresAt: { lte: new Date() } } });
  const pending = await db.pendingFileDeletion.findMany({ distinct: ["candidateId"], select: { candidateId: true } });
  const retried = await Promise.allSettled(pending.map((item) => deletePendingFiles(item.candidateId)));
  const store: RetentionStore = {
    listApplications: async () => {
      const rows = await db.application.findMany({
        select: {
          id: true, candidateId: true, stage: true, stageChangedAt: true, rejectionReason: true,
          candidate: { select: { email: true } },
          consents: { select: { withdrawnAt: true } },
        },
      });
      return rows.map((r) => toRetentionApplication(r, r.candidate.email));
    },
    anonymiseCandidate: (candidateId: string, reason: DueReason) => anonymiseCandidateInternal(candidateId, actorId, reason),
  };
  const summary = await runRetentionWithStore(store, new Date());
  const exitCasesPurged = await purgeExpiredExitCases(db, new Date());
  await emit(actorId, "retention.run", "Retention", "daily", { ...summary, exitCasesPurged, months: RETENTION_MONTHS });
  if (retried.some((result) => result.status === "rejected")) throw new Error("Some candidate files could not be removed; deletion remains queued");
  return summary;
}

/**
 * FR-M17-03. System job: called with no arguments by the cron routes (secret-protected there). Writes one event per run.
 * Pass { system: false } to require a signed-in Owner/Admin instead.
 */
export async function runRetention(options: RightsOptions = { system: true }): Promise<RetentionSummary> {
  return runRetentionInternal(await actor(options));
}

/** The admin button: requires a signed-in Owner/Admin. */
export async function runRetentionNow(): Promise<RetentionSummary> {
  return runRetentionInternal(await actor({ system: false }));
}

// ---------- Admin page reads ----------

export type CandidateLookup = { id: string; name: string; email: string; applications: number; anonymised: boolean };

export async function findCandidateByEmail(email: string): Promise<CandidateLookup | null> {
  await requireRole(...rolesFor("data.manage"));
  const c = await db.candidate.findUnique({
    where: { email: email.trim().toLowerCase() },
    select: { id: true, name: true, email: true, _count: { select: { applications: true } } },
  });
  if (!c) return null;
  return { id: c.id, name: c.name, email: c.email, applications: c._count.applications, anonymised: c.email.endsWith("@anonymised.invalid") };
}

export async function lastRetentionRun(): Promise<{ at: string; considered: number; anonymised: number } | null> {
  await requireRole(...rolesFor("data.manage"));
  const e = await db.event.findFirst({ where: { verb: "retention.run" }, orderBy: { at: "desc" } });
  if (!e) return null;
  const m = (e.meta ?? {}) as { considered?: number; anonymised?: number };
  return { at: e.at.toISOString(), considered: m.considered ?? 0, anonymised: m.anonymised ?? 0 };
}