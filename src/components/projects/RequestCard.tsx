"use client";
import { Check, X } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { answerInviteAction } from "@/app/(app)/projects/actions";

const btn = "inline-flex h-10 items-center gap-2 rounded-control px-4 text-[15px] disabled:opacity-60";

/** A project request: who asked, what it is, and the answer. A decline needs a reason. */
export function RequestCard({ id, name, description, invitedBy, message, roleTitle, dueOn }: { id: string; name: string; description: string; invitedBy: string; message: string | null; roleTitle: string | null; dueOn: string | null }) {
  const [pending, start] = useTransition();
  const [declining, setDeclining] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const answer = (action: "accept" | "decline") => start(async () => { const r = await answerInviteAction(id, action, reason); if (r.error) setError(r.error); else { setError(null); setDeclining(false); } });
  return (
    <li className="flex flex-col gap-3 py-4" data-testid="project-request">
      <div>
        <Link href={`/projects/${id}`} className="text-[17px] font-medium text-brand-strong hover:underline">{name}</Link>
        <p className="mt-0.5 text-[13px] text-muted">{invitedBy} asked you to join{roleTitle ? ` as ${roleTitle}` : ""}{dueOn ? ` · due ${dueOn}` : ""}</p>
      </div>
      <p className="line-clamp-3 max-w-[70ch] whitespace-pre-wrap text-[15px] leading-6 text-ink">{description}</p>
      {message ? <p className="max-w-[70ch] border-l-2 border-line pl-3 text-[14px] italic text-muted">{message}</p> : null}
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={pending} onClick={() => answer("accept")} className={`${btn} bg-action text-on-action hover:bg-action-hover`}><Check size={16} aria-hidden />Accept and join</button>
        <button type="button" onClick={() => { setDeclining(!declining); setError(null); }} className={`${btn} border border-line text-ink hover:bg-tint`}><X size={16} aria-hidden />Decline</button>
      </div>
      {declining ? (
        <div className="flex max-w-[560px] flex-col gap-2 rounded-card border border-line p-3">
          <label htmlFor={`why-${id}`} className="text-[13px] font-medium text-ink">Why can you not join?</label>
          <textarea id={`why-${id}`} value={reason} onChange={(e) => setReason(e.target.value)} rows={2} maxLength={1000} className="rounded-control border border-line bg-surface px-3 py-2 text-[15px]" />
          <button type="button" disabled={pending} onClick={() => answer("decline")} className={`${btn} w-fit bg-danger text-white hover:bg-[#98201f]`}>{pending ? "Saving…" : "Send my answer"}</button>
        </div>
      ) : null}
      {error ? <p role="alert" className="text-[13px] text-danger">{error}</p> : null}
    </li>
  );
}
