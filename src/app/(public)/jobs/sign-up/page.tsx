import type { Metadata } from "next";
import { connection } from "next/server";
import { requireOffice } from "@/server/hiring/jobs-portal";
import { redirect } from "next/navigation";
import { DemoCandidateButton, SignUpForm } from "@/components/jobs/AuthForms";
import { demoSite } from "@/lib/demo-site";
import { JobsFrame } from "@/components/jobs/JobsFrame";
import { getCandidate } from "@/server/hiring/candidate-auth";

export const instant = false;
export const metadata: Metadata = { title: "Create account" };
const safeNext = (v?: string) => (v && v.startsWith("/jobs") && !v.startsWith("//") && !v.includes("\\") ? v : "/jobs/me");

export default async function SignUpPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  await connection();
  await requireOffice();
  const next = safeNext((await searchParams).next);
  if (await getCandidate()) redirect(next);
  return (
    <JobsFrame>
      <h1 className="font-display text-[34px] leading-[42px] text-ink">Create your account</h1>
      <p className="mb-7 mt-2 text-[15px] text-muted">Free, and only for applying. One account for every role.</p>
      <div className="border border-line bg-surface/90 p-6"><SignUpForm next={next} />{demoSite() ? <DemoCandidateButton /> : null}</div>
    </JobsFrame>
  );
}
