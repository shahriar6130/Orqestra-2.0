import { CalendarClock, CheckCircle2, MessageSquareText, Sparkles } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { requireOffice } from "@/server/hiring/jobs-portal";
import { redirect } from "next/navigation";
import { JobsFrame } from "@/components/jobs/JobsFrame";
import { getCandidate } from "@/server/hiring/candidate-auth";
import { myApplications } from "@/server/hiring/jobs-portal";
import { OfferReply, SlotPicker } from "@/components/jobs/CandidateReplies";
import { offersForCandidate } from "@/server/hiring/offer-letter";
import { interviewsForCandidate, slotsForCandidate } from "@/server/hiring/slots";

export const instant = false;
export const metadata: Metadata = { title: "My applications", robots: { index: false } };
const day = (iso: string) => new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dhaka", day: "numeric", month: "short", year: "numeric" }).format(new Date(iso));

export default async function MyApplicationsPage() {
  await connection();
  await requireOffice();
  const me = await getCandidate();
  if (!me) redirect("/jobs/sign-in?next=/jobs/me");
  const [apps, slots, offers, booked] = await Promise.all([myApplications(me.id), slotsForCandidate(me.id), offersForCandidate(me.id), interviewsForCandidate(me.id)]);
  return (
    <JobsFrame wide>
      <h1 className="font-display text-[38px] leading-[46px] text-ink">My applications</h1>
      <p className="mt-2 text-[15px] text-muted">Signed in as {me.email}</p>
      {apps.length === 0 ? (
        <div className="mt-8 border border-line bg-surface p-10 text-center"><p className="text-[15px] text-ink">You have not applied for anything yet.</p><Link href="/jobs" className="mt-4 inline-flex h-11 items-center bg-action px-5 text-[15px] font-medium text-on-action hover:bg-action-hover">Browse open roles</Link></div>
      ) : (
        <ul className="mt-8 space-y-4">
          {apps.map((a) => (
            <li key={a.id} className="border border-line bg-surface/90 p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div><h2 className="font-display text-[24px] text-ink">{a.jobTitle}</h2><p className="text-[13px] text-muted">Applied {day(a.appliedAt)}</p></div>
                <span className="bg-tint px-3 py-1 text-[13px] font-medium text-brand-strong">{a.step}</span>
              </div>
              <p className="mt-3 text-[15px] text-ink">{a.next}</p>
              {a.interview ? (
                <div className="mt-5 flex flex-wrap items-center gap-4 border-t border-line pt-4">
                  {a.interview.state === "COMPLETED" ? (
                    <p className="inline-flex items-center gap-2 text-[15px] text-ink"><CheckCircle2 size={18} aria-hidden className="text-success" />AI interview complete. Thank you, a person will read it.</p>
                  ) : (
                    <>
                      <p className="inline-flex items-center gap-2 text-[15px] text-ink"><Sparkles size={17} aria-hidden className="text-brand-strong" />{a.interview.state === "IN_PROGRESS" ? `AI interview in progress: ${a.interview.answered} of ${a.interview.total} answered` : `Your AI interview is ready: ${a.interview.total} short questions`}</p>
                      <Link href={`/interview/${a.id}`} className="inline-flex h-11 items-center gap-2 bg-action px-5 text-[15px] font-medium text-on-action hover:bg-action-hover"><MessageSquareText size={16} aria-hidden />{a.interview.state === "IN_PROGRESS" ? "Continue interview" : "Start interview"}</Link>
                    </>
                  )}
                </div>
              ) : null}
              {booked.filter((x) => x.applicationId === a.id).map((x) => (
                <p key={x.at} className="mt-5 border-t border-line pt-4 text-[15px] text-ink"><CalendarClock size={17} aria-hidden className="mr-2 inline text-brand-strong" />Your {x.mode === "onsite" ? "on-site" : x.mode} interview: <strong>{new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dhaka", weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" }).format(new Date(x.at))}</strong> (Dhaka time).{x.meetingDetails ? <> {x.meetingDetails}</> : null}</p>
              ))}
              {slots.filter((x) => x.applicationId === a.id).map((x) => <SlotPicker key={x.requestId} requestId={x.requestId} jobTitle={x.jobTitle} mode={x.mode} slots={x.slots} />)}
              {offers.filter((x) => x.applicationId === a.id).map((x) => <OfferReply key={x.applicationId} o={x} candidateName={me.name} />)}
            </li>
          ))}
        </ul>
      )}
    </JobsFrame>
  );
}
