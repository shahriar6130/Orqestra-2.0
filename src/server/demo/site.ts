// Keeps the public demo filled with sample data: the Brightwave Studio company plus one ready-made candidate.
import { hashSync } from "bcryptjs";
import { randomBytes } from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import { DEMO_CANDIDATE_EMAIL } from "@/lib/demo-site";
import { seedDemo } from "@/server/demo/seed";

/** Seed a fresh demo company and add missing built-ins without overwriting existing agents. */
export async function ensureDemoSite(client: PrismaClient): Promise<"seeded" | "kept"> {
  const fresh = (await client.organisation.count()) === 0;
  if (fresh) { await seedDemo(client); await seedDemoCandidate(client); }
  const { seedAgents } = await import("../../../prisma/seed/agents");
  await seedAgents(client);
  await brandAsOrqestra(client);
  return fresh ? "seeded" : "kept";
}

// What the demo says about itself, in plain words. Applied by title so it also fixes an already-seeded database.
const JOB_TEXT: Record<string, string> = {
  "Senior Frontend Engineer": "We build web products for clients across South Asia, and we need someone to own the front end.\n\nWhat you'll do\n- Build interfaces in React and TypeScript, from first prototype to release.\n- Work with designers so the result looks like the design.\n- Review other people's code and help two or three engineers grow.\n\nWhat we offer\n- Hybrid: three days in the Banani office, two at home.\n- A small team and a learning budget.",
  "Product Designer": "You'll design the products we build for clients, working closely with engineers.\n\nWhat you'll do\n- Talk to clients, then turn what you learn into flows and screens.\n- Keep our design system in Figma up to date.\n- Test designs with real users and fix what doesn't work.\n\nWhat we offer\n- A studio in Banani, Dhaka.\n- Projects in fintech, health and education.",
  "Sales Executive": "You'll bring in new clients and take them from a first call to a signed proposal.\n\nWhat you'll do\n- Find and qualify leads.\n- Scope projects honestly with our designers and engineers.\n- Keep the pipeline accurate.\n\nWhat we offer\n- Base pay plus commission, with a path to account lead.",
};

/** On the public demo the sample company is Orqestra itself, and the site says plainly that it is a demo. Safe to repeat. */
export async function brandAsOrqestra(client: PrismaClient): Promise<void> {
  await client.organisation.updateMany({ data: {
    name: "Orqestra", legalName: "Orqestra (demo)", website: "https://orqestra.example",
    siteHeadline: "Find your next role",
    siteIntro: "Browse the open roles, apply with your résumé, then answer a few interview questions by voice or in writing. A person on the team reads every answer.",
    siteAbout: "Orqestra is software for hiring and HR. This site is a demo, so the company and the jobs are invented.\n\nApply to a role to see the candidate side, or use \"View as\" in the top bar to see the office.",
    siteContact: "hello@orqestra.example",
  } });
  for (const [title, description] of Object.entries(JOB_TEXT)) await client.job.updateMany({ where: { title }, data: { description } });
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

  // Two more applications so both new candidate pages have something to show: times to choose from, and an offer to answer.
  const [designer, sales] = await Promise.all(["Product Designer", "Sales Executive"].map((title) => client.job.findFirst({ where: { title, status: "OPEN" }, select: { id: true } })));
  const [admin, interviewer] = await Promise.all([client.user.findFirst({ where: { active: true, role: "ADMIN" }, select: { id: true } }), client.user.findFirst({ where: { active: true, role: "EMPLOYEE" }, orderBy: { createdAt: "asc" }, select: { id: true } })]);
  if (designer && admin && interviewer) {
    const app = await client.application.upsert({ where: { jobId_candidateId: { jobId: designer.id, candidateId: candidate.id } }, create: { jobId: designer.id, candidateId: candidate.id, stage: "SCREEN", source: "jobs portal" }, update: {} });
    const slot = (days: number, hour: number) => new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate() + days, hour - 6, 0));
    if (!(await client.interviewSlotRequest.findFirst({ where: { applicationId: app.id } }))) await client.interviewSlotRequest.create({ data: { applicationId: app.id, slots: [slot(3, 10), slot(4, 14), slot(5, 11)], interviewerIds: [interviewer.id], mode: "video", meetingDetails: "https://meet.example/orqestra-demo", requestedById: admin.id } });
  }
  if (sales && admin) {
    const app = await client.application.upsert({ where: { jobId_candidateId: { jobId: sales.id, candidateId: candidate.id } }, create: { jobId: sales.id, candidateId: candidate.id, stage: "OFFER", source: "jobs portal" }, update: {} });
    const day = (n: number) => new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate() + n));
    await client.offer.upsert({ where: { applicationId: app.id }, create: { applicationId: app.id, amount: "65000", currency: "BDT", state: "SENT", createdById: admin.id, sentAt: new Date(), startDate: day(21), validUntil: day(10), terms: "Probation: 3 months.\nWorking hours: Sunday to Thursday, 9:30 to 18:00.\nBenefits: festival bonus, health insurance and 20 days of annual leave." }, update: {} });
  }
}

/** Wipes every table (not the migration history) and seeds again. Only ever called for a DEMO_SITE deployment. */
export async function resetDemoSite(client: PrismaClient): Promise<void> {
  const tables = await client.$queryRaw<{ tablename: string }[]>`SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  if (tables.length > 0) await client.$executeRawUnsafe(`TRUNCATE ${tables.map((t) => `"${t.tablename.replace(/"/g, '""')}"`).join(", ")} RESTART IDENTITY CASCADE`);
  await ensureDemoSite(client);
}
