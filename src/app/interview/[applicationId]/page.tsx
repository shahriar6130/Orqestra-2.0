import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { InterviewRoom } from "@/components/jobs/InterviewRoom";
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
  return (
    <div className="pub">
      <InterviewRoom applicationId={view.applicationId} jobTitle={view.jobTitle} exitHref="/jobs/me" state={view.state} turns={view.turns} total={view.total} answered={view.answered} needsAdvance={view.needsAdvance} />
    </div>
  );
}
