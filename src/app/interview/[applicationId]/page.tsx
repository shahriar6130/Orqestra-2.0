import Link from "next/link";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { InterviewRoom } from "@/components/jobs/InterviewRoom";
import { getInterviewSettings } from "@/server/interview-settings";
import { getInterview } from "@/server/hiring/ai-interview";
import { getCandidate } from "@/server/hiring/candidate-auth";
import { requireOffice } from "@/server/hiring/jobs-portal";

export const instant = false;
export const metadata: Metadata = { title: "Interview", robots: { index: false } };

// The AI interview has its own full-screen page, outside the jobs site's header and footer.
export default async function InterviewPage({ params }: { params: Promise<{ applicationId: string }> }) {
  await connection();
  await requireOffice();
  const { applicationId } = await params;
  const me = await getCandidate();
  if (!me) redirect(`/jobs/sign-in?next=${encodeURIComponent(`/interview/${applicationId}`)}`);
  const view = applicationId.length <= 64 ? await getInterview(me.id, applicationId) : null;
  if (!view) notFound();
  const cfg = await getInterviewSettings();
  // Switched off by the Super Admin: an interview that was not finished cannot be started or continued.
  if (!cfg.enabled && view.state !== "COMPLETED") {
    return (
      <div className="pub">
        <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-4 px-6 py-16">
          <h1 className="text-3xl text-ink">The interview is paused</h1>
          <p className="text-muted">AI interviews are switched off at the moment, so this one cannot be taken now. Your application is safe, and the team will be in touch.</p>
          <Link href="/jobs/me" className="inline-flex h-11 w-fit items-center rounded-control bg-action px-4 text-[15px] font-medium text-on-action hover:bg-action-hover">Back to my applications</Link>
        </main>
      </div>
    );
  }
  return (
    <div className="pub">
      <InterviewRoom allow={{ voice: cfg.voice, typing: cfg.typing, readAloud: cfg.readAloud }} applicationId={view.applicationId} jobTitle={view.jobTitle} exitHref="/jobs/me" state={view.state} turns={view.turns} total={view.total} answered={view.answered} needsAdvance={view.needsAdvance} />
    </div>
  );
}
