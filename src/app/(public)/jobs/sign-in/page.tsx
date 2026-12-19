import type { Metadata } from "next";
import { connection } from "next/server";
import { requireOffice } from "@/server/hiring/jobs-portal";
import { redirect } from "next/navigation";
import { DemoCandidateButton, SignInForm } from "@/components/jobs/AuthForms";
import { demoSite } from "@/lib/demo-site";
import { JobsFrame } from "@/components/jobs/JobsFrame";
import { getCandidate } from "@/server/hiring/candidate-auth";

export const instant = false;
export const metadata: Metadata = { title: "Sign in" };
const safeNext = (v?: string) => (v && v.startsWith("/jobs") && !v.startsWith("//") && !v.includes("\\") ? v : "/jobs/me");

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  await connection();
  await requireOffice();
  const next = safeNext((await searchParams).next);
  if (await getCandidate()) redirect(next);
  if (demoSite()) redirect(`/api/demo/enter?as=CANDIDATE&to=${encodeURIComponent(next)}`); // the demo has no real sign-in
  return (
    <JobsFrame>
      <h1 className="font-display text-[34px] leading-[42px] text-ink">Sign in</h1>
      <p className="mb-7 mt-2 text-[15px] text-muted">Track your applications and take your interview.</p>
      <div className="border border-line bg-surface/90 p-6"><SignInForm next={next} />{demoSite() ? <DemoCandidateButton /> : null}</div>
    </JobsFrame>
  );
}
