import { getInterviewSettings } from "@/server/interview-settings";
import { ArrowRight, Building2, Check, ChevronLeft, FileUp, Home, MapPin, Mic, Sparkles, UserCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { requireOffice } from "@/server/hiring/jobs-portal";
import { JobApplyForm } from "@/components/jobs/JobApplyForm";
import { JobsFrame } from "@/components/jobs/JobsFrame";
import { db } from "@/server/db";
import { getCandidate } from "@/server/hiring/candidate-auth";
import { getOpenJob } from "@/server/hiring/careers";
import { readNotice } from "@/server/hiring/consent";
import { interviewMinutes, jobBlocks } from "@/lib/job-text";

export const instant = false;
export const metadata: Metadata = { title: "Job" };
const MODE: Record<string, { label: string; icon: typeof Home }> = { remote: { label: "Remote", icon: Home }, hybrid: { label: "Hybrid", icon: Building2 }, onsite: { label: "On-site", icon: MapPin } };

export default async function JobPage({ params }: { params: Promise<{ jobId: string }> }) {
  await connection();
  await requireOffice();
  const { jobId } = await params;
  const [job, me] = await Promise.all([getOpenJob(jobId), getCandidate()]);
  const back = <Link href="/jobs" className="inline-flex items-center gap-1 text-[14px] text-brand-strong underline-offset-4 hover:underline"><ChevronLeft size={15} aria-hidden />All roles</Link>;
  if (!job) return <JobsFrame wide>{back}<p role="status" className="mt-6 border border-line bg-surface p-8 text-[15px] text-ink">This role is closed or does not exist.</p></JobsFrame>;

  const extra = await db.job.findUnique({ where: { id: job.id }, select: { aiInterview: true, aiInterviewQuestions: true } });
  const interview = (extra?.aiInterview ?? false) && (await getInterviewSettings()).enabled;
  const existing = me ? await db.application.findFirst({ where: { jobId: job.id, candidateId: me.id }, select: { id: true } }) : null;
  const notice = me && !existing ? await readNotice("en").catch(() => null) : null;
  const Mode = MODE[job.workMode] ?? MODE.onsite;
  const here = `/jobs/${job.id}`;

  const blocks = jobBlocks(job.description);
  const steps = [
    { icon: FileUp, label: "Apply with your résumé" },
    ...(interview ? [{ icon: Mic, label: `Talk to our AI interviewer, about ${interviewMinutes(extra?.aiInterviewQuestions ?? 5)} minutes` }] : []),
    { icon: UserCheck, label: "A person on the team replies" },
  ];

  return (
    <JobsFrame flush>
      <section className="relative">
        <div className="relative z-10 mx-auto max-w-6xl px-5 pb-12 pt-8">
          {back}
          <h1 className="mt-6 max-w-[22ch] font-display text-[40px] leading-[1.08] text-ink sm:text-[54px]">{job.title}</h1>
          <ul className="mt-6 flex flex-wrap gap-2 text-[14px] text-ink">
            {job.department ? <li className="inline-flex items-center gap-1.5 border border-line bg-surface/85 px-3 py-1.5"><Building2 size={14} aria-hidden />{job.department}</li> : null}
            <li className="inline-flex items-center gap-1.5 border border-line bg-surface/85 px-3 py-1.5"><Mode.icon size={14} aria-hidden />{Mode.label}</li>
            {interview ? <li className="inline-flex items-center gap-1.5 bg-action px-3 py-1.5 text-on-action"><Sparkles size={14} aria-hidden />AI interview · voice or text</li> : null}
          </ul>
        </div>
      </section>

      <div className="mx-auto grid max-w-6xl items-start gap-12 px-5 py-12 lg:grid-cols-[minmax(0,1fr)_380px]">
        <article className="max-w-[68ch]">
          {blocks.map((b, i) => b.kind === "h" ? <h2 key={i} className="mb-3 mt-10 font-display text-[26px] leading-8 text-ink first:mt-0">{b.text}</h2>
            : b.kind === "ul" ? <ul key={i} className="mb-5 space-y-2.5">{b.items.map((it) => <li key={it} className="flex items-start gap-3 text-[17px] leading-8 text-ink"><span aria-hidden className="mt-3 size-1.5 shrink-0 bg-brand" />{it}</li>)}</ul>
            : <p key={i} className="mb-5 text-[17px] leading-8 text-ink">{b.text}</p>)}
          {job.criteria.length > 0 ? (
            <section className="mt-10 border-t border-line pt-8">
              <h2 className="font-display text-[26px] leading-8 text-ink">What we look for</h2>
              <ul className="mt-4 space-y-3">
                {job.criteria.map((c) => (
                  <li key={c.label} className="flex items-start gap-3 text-[17px] leading-8 text-ink"><Check size={18} aria-hidden className="mt-2 shrink-0 text-brand-strong" /><span>{c.label}{c.must ? <span className="ml-2 bg-tint px-2 py-0.5 text-[12px] text-brand-strong">Must have</span> : null}</span></li>
                ))}
              </ul>
            </section>
          ) : null}
        </article>

        <aside aria-labelledby="apply-h" className="border border-line bg-surface/95 p-7 shadow-float lg:sticky lg:top-24">
          <h2 id="apply-h" className="font-display text-[26px] leading-8 text-ink">Apply for this role</h2>
          <ol className="mt-4 space-y-3">
            {steps.map((st, i) => <li key={st.label} className="flex items-start gap-3 text-[14px] leading-6 text-ink"><span className="grid size-7 shrink-0 place-items-center bg-tint text-brand-strong"><st.icon size={15} aria-hidden /></span><span className="pt-0.5"><span className="mr-1.5 text-muted">{i + 1}.</span>{st.label}</span></li>)}
          </ol>
          <div className="mt-6 border-t border-line pt-6">
            {!me ? (
              <div className="space-y-3">
                <Link href={`/jobs/sign-up?next=${encodeURIComponent(here)}`} className="inline-flex h-12 w-full items-center justify-center gap-2 bg-action px-5 text-[16px] font-medium text-on-action transition-colors duration-fast hover:bg-action-hover">Create an account to apply<ArrowRight size={18} aria-hidden /></Link>
                <Link href={`/jobs/sign-in?next=${encodeURIComponent(here)}`} className="inline-flex h-12 w-full items-center justify-center border border-line px-5 text-[15px] text-ink hover:bg-tint">I already have an account</Link>
              </div>
            ) : existing ? (
              <div className="space-y-3"><p className="text-[15px] text-ink">You have already applied for this role.</p><Link href="/jobs/me" className="inline-flex h-12 w-full items-center justify-center bg-action px-5 text-[15px] font-medium text-on-action hover:bg-action-hover">Go to my applications</Link></div>
            ) : notice ? (
              <>
                <p className="mb-4 text-[14px] text-muted">Applying as <span className="text-ink">{me.name}</span> ({me.email}).</p>
                <JobApplyForm jobId={job.id} notice={{ version: notice.version ?? "n/a", body: notice.body }} interview={interview} />
              </>
            ) : <p role="alert" className="text-[14px] text-danger">Applications are not available right now. Please try again later.</p>}
          </div>
        </aside>
      </div>
    </JobsFrame>
  );
}
