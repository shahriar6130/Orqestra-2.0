"use client";
// Under the offer: what the letter says (start date, reply-by date, other terms), a PDF preview, and what the candidate answered.
import { FileText } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { saveLetterAction } from "@/app/(app)/hiring/letter-actions";
import { Button } from "@/components/ui/Button";
import { inputCls, labelCls, textareaCls } from "./fields";

export type LetterView = { offerId: string; state: string; startDate: string | null; validUntil: string | null; terms: string | null; signedName: string | null; signedAt: string | null; declineReason: string | null };

export function OfferLetterPanel({ applicationId, letter }: { applicationId: string; letter: LetterView }) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const editable = letter.state === "DRAFT" || letter.state === "APPROVED";
  return (
    <div className="mt-6 border-t border-line pt-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-[15px] font-semibold text-ink">Offer letter</h3>
        <a href={`/api/offers/${applicationId}/letter`} className="inline-flex h-10 items-center gap-2 rounded-control border border-line px-4 text-[15px] text-ink hover:bg-tint"><FileText size={16} aria-hidden />{letter.state === "SENT" || letter.state === "ACCEPTED" || letter.state === "DECLINED" ? "Download the letter (PDF)" : "Preview the letter (PDF)"}</a>
      </div>
      {editable ? (
        <form className="grid gap-3" onSubmit={(e) => {
          e.preventDefault(); const f = new FormData(e.currentTarget); setMsg(null);
          start(async () => {
            const r = await saveLetterAction(applicationId, letter.offerId, { startDate: String(f.get("startDate") ?? ""), validUntil: String(f.get("validUntil") ?? ""), terms: String(f.get("terms") ?? "") });
            setMsg(r.ok ? { ok: true, text: "Saved. The letter uses these details." } : { ok: false, text: r.error }); if (r.ok) router.refresh();
          });
        }}>
          <div className="grid gap-3 sm:grid-cols-2">
            <div><label className={labelCls} htmlFor="ol-start">Start date</label><input id="ol-start" name="startDate" type="date" defaultValue={letter.startDate ?? ""} className={inputCls} /></div>
            <div><label className={labelCls} htmlFor="ol-until">Candidate should reply by</label><input id="ol-until" name="validUntil" type="date" defaultValue={letter.validUntil ?? ""} className={inputCls} /></div>
          </div>
          <div><label className={labelCls} htmlFor="ol-terms">Other terms (shown in the letter)</label><textarea id="ol-terms" name="terms" rows={4} maxLength={4000} defaultValue={letter.terms ?? ""} placeholder="Probation, working hours, benefits, notice period…" className={textareaCls} /></div>
          <div className="flex flex-wrap items-center gap-3"><Button type="submit" disabled={pending}>Save letter details</Button>{msg ? <p role={msg.ok ? "status" : "alert"} className={`text-[13px] ${msg.ok ? "text-success" : "text-danger"}`}>{msg.text}</p> : null}</div>
        </form>
      ) : (
        <dl className="grid gap-1 text-[14px] text-ink sm:grid-cols-[180px_1fr]">
          <dt className="text-muted">Start date</dt><dd>{letter.startDate ?? "To be agreed"}</dd>
          <dt className="text-muted">Reply by</dt><dd>{letter.validUntil ?? "No date"}</dd>
          {letter.terms ? <><dt className="text-muted">Other terms</dt><dd className="whitespace-pre-wrap">{letter.terms}</dd></> : null}
          {letter.state === "ACCEPTED" && letter.signedName ? <><dt className="text-muted">Accepted by</dt><dd>{letter.signedName}, typed their full name on {letter.signedAt?.slice(0, 16).replace("T", " ")} UTC</dd></> : null}
          {letter.state === "DECLINED" ? <><dt className="text-muted">Declined</dt><dd>{letter.declineReason ?? "No reason given"}</dd></> : null}
          {letter.state === "SENT" ? <><dt className="text-muted">Status</dt><dd>Sent. Waiting for the candidate to answer on their My applications page.</dd></> : null}
        </dl>
      )}
    </div>
  );
}
