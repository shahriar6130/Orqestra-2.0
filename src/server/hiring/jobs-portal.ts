// Read side of the /jobs portal: the public job list, and a signed-in candidate's own applications.
import { redirect } from "next/navigation";
import { getInterviewSettings } from "@/server/interview-settings";
import { databaseUrl } from "@/server/database-config";
import { db } from "@/server/db";
import { resolveWebsite, type PublicWebsite } from "@/lib/website";
import { plainStage, nextStep } from "./portal";
import type { Stage } from "./stages";

export const WORK_MODES = ["remote", "hybrid", "onsite"] as const;

export type JobCard = { id: string; title: string; department: string | null; workMode: string; blurb: string; postedAt: string; aiInterview: boolean };

const blurb = (text: string) => {
  const flat = (text.split(/\n\s*\n/)[0] ?? text).replace(/\s+/g, " ").trim(); // the first paragraph reads best on a card
  return flat.length > 170 ? `${flat.slice(0, 167).trimEnd()}…` : flat;
};

export async function searchJobs(filter: { q?: string; mode?: string; department?: string }): Promise<{ jobs: JobCard[]; departments: string[] }> {
  const q = (filter.q ?? "").trim().slice(0, 80);
  const interviewsOn = (await getInterviewSettings()).enabled;
  const [rows, depts] = await Promise.all([
    db.job.findMany({
      where: {
        status: "OPEN",
        ...(filter.mode && (WORK_MODES as readonly string[]).includes(filter.mode) ? { workMode: filter.mode } : {}),
        ...(filter.department ? { department: filter.department.slice(0, 80) } : {}),
        ...(q ? { OR: [{ title: { contains: q, mode: "insensitive" } }, { description: { contains: q, mode: "insensitive" } }, { department: { contains: q, mode: "insensitive" } }] } : {}),
      },
      orderBy: { createdAt: "desc" }, take: 100,
      select: { id: true, title: true, department: true, workMode: true, description: true, createdAt: true, aiInterview: true },
    }),
    db.job.findMany({ where: { status: "OPEN", department: { not: null } }, distinct: ["department"], select: { department: true }, orderBy: { department: "asc" } }),
  ]);
  return {
    jobs: rows.map((j) => ({ id: j.id, title: j.title, department: j.department, workMode: j.workMode, blurb: blurb(j.description), postedAt: j.createdAt.toISOString(), aiInterview: j.aiInterview && interviewsOn })),
    departments: depts.flatMap((d) => (d.department ? [d.department] : [])),
  };
}

export type MyApplication = {
  id: string; jobTitle: string; appliedAt: string; step: string; next: string;
  interview: null | { state: "INVITED" | "IN_PROGRESS" | "COMPLETED"; answered: number; total: number };
};

export async function myApplications(candidateId: string): Promise<MyApplication[]> {
  const interviewsOn = (await getInterviewSettings()).enabled;
  const rows = await db.application.findMany({
    where: { candidateId }, orderBy: { createdAt: "desc" }, take: 50,
    select: { id: true, stage: true, createdAt: true, rejectionReason: true, job: { select: { title: true } }, aiInterview: { select: { state: true, questionCount: true, _count: { select: { turns: { where: { role: "CANDIDATE" } } } } } } },
  });
  return rows.map((a) => {
    const withdrawn = a.rejectionReason === "withdrawn_by_candidate";
    return {
      id: a.id, jobTitle: a.job.title, appliedAt: a.createdAt.toISOString(),
      step: withdrawn ? "Withdrawn" : plainStage(a.stage as Stage), next: nextStep(a.stage as Stage, withdrawn),
      interview: a.aiInterview && (interviewsOn || a.aiInterview.state === "COMPLETED") ? { state: a.aiInterview.state, answered: a.aiInterview._count.turns, total: a.aiInterview.questionCount } : null,
    };
  });
}

/**
 * The public pages need a configured office with a company, and the website switched on. Until the office exists
 * the visitor goes to where staff set it up; when a Super Admin has switched the website off they see the closed page.
 */
export async function requireOffice(): Promise<PublicWebsite & { company: string; logo: boolean }> {
  const state = await siteState();
  if (!state.ready || !state.site.active) redirect("/jobs/closed");
  return state.site;
}

export type SiteState = { ready: false } | { ready: true; site: PublicWebsite & { company: string; logo: boolean } };

/** Not ready: no database or no company yet. Visitors are never sent to setup; only staff reach it, through /work. */
export async function siteState(): Promise<SiteState> {
  if (!databaseUrl()) return { ready: false };
  let org: Awaited<ReturnType<typeof readOrg>> = null;
  try { org = await readOrg(); } catch { /* the database is not reachable: treated like "not ready" */ }
  if (!org) return { ready: false };
  return { ready: true, site: { ...resolveWebsite(org, org.name), company: org.name, logo: Boolean(org.logoPath) } };
}

const readOrg = () => db.organisation.findFirst({ select: { name: true, logoPath: true, siteActive: true, siteHeadline: true, siteIntro: true, siteAbout: true, siteContact: true } });
