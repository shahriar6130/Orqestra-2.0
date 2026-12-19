// Public careers page and application form (M13, FR-M13-01 to -03). Owner: Person C.
// Read side: OPEN jobs only, with public fields only. Write side: the same intake as the admin form
// (intake.ts: checks, consent with its version, honeypot, 5 per IP per hour), with three public rules:
//   1. a job that is not OPEN is "not found" (drafts and closed jobs never take public applications);
//   2. the answer never carries an application id, and a repeat application gets the same thank-you,
//      so the form cannot be used to learn who has applied;
//   3. messages are plain and in the visitor's language.
import { db } from "@/server/db";
import { emit } from "@/server/events";
import { t, type Locale } from "@/lib/i18n";
import type { Criterion } from "./criteria";
import { removeResume, saveResume } from "./files";
import { extractText } from "./extract";
import { prismaIntakeStore } from "./intake-server";
import { createRateLimiter, MSG, processIntake, type IntakeDeps, type IntakeInput, type IntakeResult, type IntakeStore, type RateLimiter } from "./intake";

export const PUBLIC_SOURCE = "careers page";

export function localeOf(v: unknown): Locale {
  return v === "bn" ? "bn" : "en";
}

// ---- read side ----

export type PublicJob = {
  id: string;
  title: string;
  department: string | null;
  workMode: string;
  description: string;
  criteria: { label: string; must: boolean }[];
};

/** Only label and must; criterion ids and anything else stay internal. */
export function publicCriteria(raw: unknown): PublicJob["criteria"] {
  if (!Array.isArray(raw)) return [];
  return (raw as Partial<Criterion>[])
    .filter((c) => c && typeof c.label === "string" && c.label.trim() !== "")
    .map((c) => ({ label: c.label!.trim(), must: c.must === true }));
}

export async function listOpenJobs() {
  return db.job.findMany({
    where: { status: "OPEN" },
    orderBy: { createdAt: "desc" },
    select: { id: true, title: true, department: true, workMode: true },
  });
}

export async function getOpenJob(id: string): Promise<PublicJob | null> {
  if (!id || id.length > 64) return null;
  const job = await db.job.findFirst({
    where: { id, status: "OPEN" },
    select: { id: true, title: true, department: true, workMode: true, description: true, criteria: true },
  });
  return job ? { ...job, criteria: publicCriteria(job.criteria) } : null;
}

// ---- write side ----

/** Wraps a store so that only OPEN jobs exist for the public form. */
export function openJobsOnly(store: IntakeStore): IntakeStore {
  return {
    ...store,
    findJob: async (id) => {
      const job = await store.findJob(id);
      return job && job.status === "OPEN" ? job : null;
    },
  };
}

// Intake messages that the public sees, by the admin-form message they replace.
const PUBLIC_KEY: Partial<Record<string, string>> = {
  [MSG.bot]: "careers.err.generic",
  [MSG.generic]: "careers.err.generic",
  [MSG.consent]: "careers.err.consent",
  [MSG.noFile]: "careers.err.noFile",
  [MSG.tooBig]: "careers.err.tooBig",
  [MSG.empty]: "careers.err.empty",
  [MSG.type]: "careers.err.type",
  [MSG.mismatch]: "careers.err.mismatch",
  [MSG.rate]: "careers.err.rate",
  [MSG.noJob]: "careers.err.closed",
  [MSG.closed]: "careers.err.closed",
};
const FIELD_KEY: [RegExp, string][] = [
  [/name/i, "careers.err.name"],
  [/email/i, "careers.err.email"],
  [/phone/i, "careers.err.phone"],
  [/cover note/i, "careers.err.note"],
];

export function publicError(error: string, lang: Locale): string {
  const key = PUBLIC_KEY[error] ?? FIELD_KEY.find(([re]) => re.test(error))?.[1] ?? "careers.err.generic";
  return t(key, lang);
}

export type PublicResult = { ok: true; message: string } | { ok: false; error: string; retryAfterMs?: number };

/** No application id, no duplicate flag, no text-extraction notes: one thank-you for every success. */
export function toPublicResult(result: IntakeResult, lang: Locale): PublicResult {
  if (result.ok) return { ok: true, message: t("careers.thanks", lang) };
  return { ok: false, error: publicError(result.error, lang), ...(result.retryAfterMs ? { retryAfterMs: result.retryAfterMs } : {}) };
}

export async function publicIntakeWith(
  deps: IntakeDeps, input: IntakeInput, lang: Locale, onCreated?: (applicationId: string) => Promise<unknown>, source: string = PUBLIC_SOURCE,
): Promise<PublicResult> {
  const fields = { ...input.fields, source };
  const result = await processIntake({ ...deps, store: openJobsOnly(deps.store) }, { ...input, fields });
  if (result.ok && !result.duplicate && onCreated) await onCreated(result.applicationId).catch(() => {});
  return toPublicResult(result, lang);
}

const g = globalThis as unknown as { __orqCareersLimiter?: RateLimiter };
/** Its own 5-per-IP-per-hour limiter, so public visitors never use up the office's admin-form allowance.
 * In memory, per process: more than one instance needs a shared store (docs/deploy.md). */
export function publicLimiter(): RateLimiter {
  return (g.__orqCareersLimiter ??= createRateLimiter());
}

/** No sign-in. Events carry no actor: the candidate is not a user. */
export async function submitPublicApplication(input: IntakeInput, lang: Locale): Promise<PublicResult> {
  const deps: IntakeDeps = {
    store: prismaIntakeStore(),
    limiter: publicLimiter(),
    saveFile: saveResume,
    removeFile: removeResume,
    extract: extractText,
    emit: (verb, type, id, meta) => emit(null, verb, type, id, { ...meta, source: PUBLIC_SOURCE }),
  };
  // The candidate gets a "received" email with their portal link (FR-M16-01).
  return publicIntakeWith(deps, input, lang, async (id) => (await import("./mail")).sendStageEmail(id, "APPLIED"));
}

export const JOBS_SOURCE = "jobs portal";

/** A signed-in /jobs candidate applies. Name and email come from the account, never from the form. */
export async function submitJobsApplication(input: IntakeInput, lang: Locale): Promise<PublicResult> {
  const deps: IntakeDeps = {
    store: prismaIntakeStore(),
    limiter: publicLimiter(),
    saveFile: saveResume,
    removeFile: removeResume,
    extract: extractText,
    emit: (verb, type, id, meta) => emit(null, verb, type, id, { ...meta, source: JOBS_SOURCE }),
  };
  return publicIntakeWith(deps, input, lang, async (id) => (await import("./mail")).sendStageEmail(id, "APPLIED"), JOBS_SOURCE);
}
