import { ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { requireOffice } from "@/server/hiring/jobs-portal";
import { InterviewRoom } from "@/components/jobs/InterviewRoom";
import { JobsFrame } from "@/components/jobs/JobsFrame";
import { getCandidate } from "@/server/hiring/candidate-auth";
import { getInterview } from "@/server/hiring/ai-interview";

export const instant = false;
export const metadata: Metadata = { title: "Interview", robots: { index: false } };

export default async function InterviewPage({ params }: { params: Promise<{ applicationId: string }> }) {
  await connection();
  await requireOffice();
  const { applicationId } = await params;
  const me = await getCandidate();
  if (!me) redirect(`/jobs/sign-in?next=${encodeURIComponent(`/jobs/me/interview/${applicationId}`)}`);
  const view = applicationId.length <= 64 ? await getInterview(me.id, applicationId) : null;
  if (!view) notFound();
  return (
    <JobsFrame wide>
      <Link href="/jobs/me" className="inline-flex items-center gap-1 text-[14px] text-brand-strong underline-offset-4 hover:underline"><ChevronLeft size={15} aria-hidden />My applications</Link>
      <h1 className="mb-6 mt-4 font-display text-[32px] leading-[40px] text-ink">{view.jobTitle}: interview</h1>
      <InterviewRoom applicationId={view.applicationId} state={view.state} turns={view.turns} total={view.total} answered={view.answered} needsAdvance={view.needsAdvance} />
    </JobsFrame>
  );
}
