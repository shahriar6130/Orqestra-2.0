// Keeps the public demo filled with sample data: the Brightwave Studio company plus one ready-made candidate.
import { hashSync } from "bcryptjs";
import { randomBytes } from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import { DEMO_CANDIDATE_EMAIL } from "@/lib/demo-site";
import { seedDemo } from "@/server/demo/seed";

/** Seeds an empty database. Safe to run on every deploy: it does nothing once a company exists. */
export async function ensureDemoSite(client: PrismaClient): Promise<"seeded" | "kept"> {
  if ((await client.organisation.count()) > 0) return "kept";
  await seedDemo(client);
  await seedDemoCandidate(client);
  return "seeded";
}

/** One verified candidate who has applied and is invited to the AI interview, so the visitor side can be shown at once. */
async function seedDemoCandidate(client: PrismaClient): Promise<void> {
  const job = await client.job.findFirst({ where: { status: "OPEN" }, orderBy: { createdAt: "asc" }, select: { id: true, aiInterviewQuestions: true } });
  const candidate = await client.candidate.upsert({
    where: { email: DEMO_CANDIDATE_EMAIL },
    create: { email: DEMO_CANDIDATE_EMAIL, name: "Demo Candidate", passwordHash: hashSync(randomBytes(24).toString("hex"), 10), emailVerifiedAt: new Date() },
    update: { emailVerifiedAt: new Date() },
  });
  if (!job) return;
  const application = await client.application.upsert({
    where: { jobId_candidateId: { jobId: job.id, candidateId: candidate.id } },
    create: { jobId: job.id, candidateId: candidate.id, source: "jobs portal" },
    update: {},
  });
  await client.aiInterview.upsert({ where: { applicationId: application.id }, create: { applicationId: application.id, questionCount: job.aiInterviewQuestions }, update: {} });
}

/** Wipes every table (not the migration history) and seeds again. Only ever called for a DEMO_SITE deployment. */
export async function resetDemoSite(client: PrismaClient): Promise<void> {
  const tables = await client.$queryRaw<{ tablename: string }[]>`SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  if (tables.length > 0) await client.$executeRawUnsafe(`TRUNCATE ${tables.map((t) => `"${t.tablename.replace(/"/g, '""')}"`).join(", ")} RESTART IDENTITY CASCADE`);
  await ensureDemoSite(client);
}
