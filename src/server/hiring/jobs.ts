// Jobs and criteria (FR-M9-01..03). Every function starts with requireRole.
import { z } from "zod";
import { db } from "@/server/db";
import { emit } from "@/server/events";
import { requireRole } from "@/server/guard";
import { protectedWarning, validateCriteria, type Criterion } from "./criteria";

export const WORK_MODES = ["onsite", "hybrid", "remote"] as const;
export const WORK_MODE_LABEL: Record<(typeof WORK_MODES)[number], string> = { onsite: "On site", hybrid: "Hybrid", remote: "Remote" };

export const jobFieldsSchema = z.object({
  title: z.string().trim().min(2, "Enter a job title.").max(120, "The title is too long."),
  department: z.string().trim().max(80).optional().or(z.literal("").transform(() => undefined)),
  workMode: z.enum(WORK_MODES, { error: "Choose on site, hybrid or remote." }),
  description: z.string().trim().min(10, "Describe the job in a few lines.").max(10000, "The description is too long."),
  aiInterview: z.boolean().default(true),
  aiInterviewInstructions: z.string().trim().max(1500, "Keep the AI instructions under 1,500 characters.").optional().transform((v) => v || undefined),
  aiInterviewLanguage: z.enum(["en", "bn", "candidate"]).default("en"),
  aiInterviewStyle: z.enum(["friendly", "standard", "challenging"]).default("standard"),
  aiInterviewQuestions: z.number().int().min(3, "Ask between 3 and 10 interview questions.").max(10, "Ask between 3 and 10 interview questions.").default(5),
});

export type JobInput = { title: string; department?: string; workMode: string; description: string; criteria: unknown; aiInterview?: boolean; aiInterviewQuestions?: number; aiInterviewInstructions?: string; aiInterviewLanguage?: string; aiInterviewStyle?: string };
export type JobResult = { ok: true; id: string } | { ok: false; error: string };

function parseJob(input: JobInput): { ok: true; fields: z.infer<typeof jobFieldsSchema>; criteria: Criterion[] } | { ok: false; error: string } {
  const f = jobFieldsSchema.safeParse(input);
  if (!f.success) return { ok: false, error: f.error.issues[0]?.message ?? "Check the job details." };
  const protectedInInstructions = f.data.aiInterviewInstructions ? protectedWarning(f.data.aiInterviewInstructions) : null;
  if (protectedInInstructions) return { ok: false, error: `AI instructions: ${protectedInInstructions}` };
  const c = validateCriteria(input.criteria);
  if (!c.ok) return c;
  return { ok: true, fields: f.data, criteria: c.criteria };
}

/** Creates a job. It goes on the public website straight away; HR can hide it later from the Hiring tab. */
export async function createJob(input: JobInput): Promise<JobResult> {
  const user = await requireRole("ADMIN", "SUPER_ADMIN");
  const p = parseJob(input);
  if (!p.ok) return p;
  const job = await db.job.create({
    data: { ...p.fields, criteria: p.criteria as never, status: "OPEN" },
    select: { id: true },
  });
  await emit(user.id, "job.created", "Job", job.id, { title: p.fields.title });
  return { ok: true, id: job.id };
}

export async function updateJob(id: string, input: JobInput): Promise<JobResult> {
  const user = await requireRole("ADMIN", "SUPER_ADMIN");
  const p = parseJob(input);
  if (!p.ok) return p;
  const existing = await db.job.findUnique({ where: { id }, select: { id: true, status: true } });
  if (!existing) return { ok: false, error: "This job could not be found." };
  if (existing.status === "CLOSED") return { ok: false, error: "This job is closed and cannot be edited." };
  await db.job.update({ where: { id }, data: { ...p.fields, aiInterviewInstructions: p.fields.aiInterviewInstructions ?? null, criteria: p.criteria as never } }); // empty instructions clear the old ones
  await emit(user.id, "job.updated", "Job", id, { title: p.fields.title });
  return { ok: true, id };
}

/** DRAFT becomes OPEN. Criteria are checked again so a job never opens with an invalid list. */
export async function publishJob(id: string): Promise<JobResult> {
  const user = await requireRole("ADMIN", "SUPER_ADMIN");
  const job = await db.job.findUnique({ where: { id }, select: { status: true, criteria: true } });
  if (!job) return { ok: false, error: "This job could not be found." };
  if (job.status !== "DRAFT") return { ok: false, error: "Only a draft job can be published." };
  const c = validateCriteria(job.criteria);
  if (!c.ok) return c;
  await db.job.update({ where: { id }, data: { status: "OPEN" } });
  await emit(user.id, "job.published", "Job", id);
  return { ok: true, id };
}

/** Shows a job on the public website (OPEN) or hides it (back to draft). Closed jobs stay closed. */
export async function setJobOnWebsite(id: string, on: boolean): Promise<JobResult> {
  const user = await requireRole("ADMIN", "SUPER_ADMIN");
  const job = await db.job.findUnique({ where: { id }, select: { status: true, criteria: true } });
  if (!job) return { ok: false, error: "This job could not be found." };
  if (job.status === "CLOSED") return { ok: false, error: "This job is closed." };
  if (on) { const c = validateCriteria(job.criteria); if (!c.ok) return c; }
  const status = on ? "OPEN" : "DRAFT";
  if (job.status !== status) {
    await db.job.update({ where: { id }, data: { status } });
    await emit(user.id, on ? "job.published" : "job.updated", "Job", id, on ? undefined : { hidden: true });
  }
  return { ok: true, id };
}

const VIEW_ROLES = ["ADMIN", "SUPER_ADMIN"] as const;

export async function listJobs() {
  await requireRole(...VIEW_ROLES);
  const rows = await db.job.findMany({
    orderBy: { createdAt: "desc" },
    select: { id: true, title: true, department: true, workMode: true, status: true, createdAt: true, _count: { select: { applications: true } } },
  });
  return rows;
}

export async function getJob(id: string) {
  await requireRole(...VIEW_ROLES);
  const job = await db.job.findUnique({
    where: { id },
    include: {
      applications: {
        orderBy: { createdAt: "desc" },
        select: { id: true, stage: true, createdAt: true, candidate: { select: { name: true, email: true } } },
      },
    },
  });
  if (!job) return null;
  const parsed = validateCriteria(job.criteria);
  const criteria: Criterion[] = Array.isArray(job.criteria) ? (job.criteria as Criterion[]) : [];
  return { ...job, criteria: parsed.ok ? parsed.criteria : criteria };
}
