// What a recruiter sees of a candidate's written AI interview: the transcript, and an advisory reading aid.
import { Bot, CheckCircle2, CircleDashed } from "lucide-react";
import { Card } from "@/components/ui/Card";
import type { RecruiterInterview } from "@/server/hiring/ai-interview";

export function AiInterviewPanel({ interview, when }: { interview: RecruiterInterview; when: string | null }) {
  const a = interview.assessment;
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-[18px] font-semibold text-ink"><Bot size={18} aria-hidden className="text-brand-strong" />AI interview</h2>
        <span className="bg-tint px-3 py-1 text-[13px] font-medium text-brand-strong">{interview.state === "COMPLETED" ? `Completed${when ? ` ${when}` : ""}` : interview.state === "IN_PROGRESS" ? `In progress: ${interview.answered} of ${interview.total} answered` : "Invited, not started"}</span>
      </div>
      {interview.state === "INVITED" ? <p className="mt-3 text-[15px] text-muted">The candidate has not started yet.</p> : (
        <>
          {a ? (
            <div className="mt-4 space-y-4">
              <p className="border-l-2 border-brand bg-tint/60 px-4 py-3 text-[13px] text-muted">Written by an AI as a reading aid. It does not score or rank anyone, and it can be wrong. Quotes are checked against the candidate&rsquo;s own words. A person makes every decision.</p>
              <p className="text-[15px] leading-7 text-ink">{a.summary}</p>
              <ul className="space-y-2">
                {a.criteria.map((c) => (
                  <li key={c.id} className="flex items-start gap-3 text-[15px]">
                    {c.evidenced ? <CheckCircle2 size={18} aria-label="Evidence found" className="mt-0.5 shrink-0 text-success" /> : <CircleDashed size={18} aria-label="No evidence found" className="mt-0.5 shrink-0 text-muted" />}
                    <span><span className="text-ink">{c.label}</span>{c.must ? <span className="ml-2 text-[12px] text-muted">must have</span> : null}{c.quote ? <q className="mt-0.5 block text-[14px] text-muted">{c.quote}</q> : null}</span>
                  </li>
                ))}
              </ul>
              {a.followUps.length > 0 ? <div><h3 className="text-[15px] font-medium text-ink">Questions to ask next</h3><ul className="mt-1 list-disc space-y-1 pl-5 text-[15px] text-ink">{a.followUps.map((f) => <li key={f}>{f}</li>)}</ul></div> : null}
            </div>
          ) : interview.state === "COMPLETED" ? <p className="mt-3 text-[14px] text-muted">The AI reading aid was not available when this finished. The full transcript is below.</p> : null}
          <details className="mt-5 border-t border-line pt-4">
            <summary className="cursor-pointer text-[15px] font-medium text-brand-strong">Full transcript ({interview.turns.length} messages)</summary>
            <ol className="mt-3 space-y-3">
              {interview.turns.map((t, i) => (
                <li key={i} className="text-[15px] leading-7"><span className="mr-2 text-[12px] font-semibold uppercase tracking-wide text-muted">{t.role === "AI" ? "Interviewer" : "Candidate"}</span><span className="whitespace-pre-wrap break-words text-ink">{t.text}</span></li>
              ))}
            </ol>
          </details>
        </>
      )}
    </Card>
  );
}
