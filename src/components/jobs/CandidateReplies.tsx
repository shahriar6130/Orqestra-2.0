"use client";
// On the candidate's My applications page: pick an interview time, and read and answer a job offer.
import { CalendarClock, FileText, PartyPopper } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { chooseSlotAction, respondOfferAction } from "@/app/(public)/jobs/me/actions";

const when = (iso: string) => new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dhaka", weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" }).format(new Date(iso));
const btn = "inline-flex h-11 items-center gap-2 px-5 text-[15px] font-medium";

export function SlotPicker({ requestId, jobTitle, mode, slots }: { requestId: string; jobTitle: string; mode: string; slots: string[] }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (done) return <p role="status" className="mt-5 border-t border-line pt-4 text-[15px] text-ink"><CalendarClock size={17} aria-hidden className="mr-2 inline text-success" />Your interview is booked for {when(done)} (Dhaka time). We emailed you the details.</p>;
  return (
    <div className="mt-5 border-t border-line pt-4">
      <p className="inline-flex items-center gap-2 text-[15px] font-medium text-ink"><CalendarClock size={17} aria-hidden className="text-brand-strong" />Choose a time for your {mode === "onsite" ? "on-site" : mode} interview for {jobTitle}</p>
      <p className="mt-1 text-[13px] text-muted">Times are in Dhaka time. Pick the one that suits you.</p>
      <ul className="mt-3 flex flex-wrap gap-2">
        {slots.map((s) => <li key={s}><button type="button" disabled={pending} onClick={() => { setError(null); start(async () => { const r = await chooseSlotAction(requestId, s); if (!r.ok) { setError(r.error); router.refresh(); return; } setDone(s); router.refresh(); }); }} className={`${btn} border border-line bg-surface text-ink hover:bg-tint disabled:opacity-60`}>{when(s)}</button></li>)}
      </ul>
      {error ? <p role="alert" className="mt-2 text-[14px] text-danger">{error}</p> : null}
    </div>
  );
}

export function OfferReply({ o }: { o: { applicationId: string; jobTitle: string; organisation: string; state: "SENT" | "ACCEPTED" | "DECLINED"; amountText: string; startDate: string | null; validUntil: string | null; terms: string | null; expired: boolean; signedName: string | null }; candidateName: string }) {
  const router = useRouter();
  const [mode, setMode] = useState<"accept" | "decline" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const letter = <a href={`/api/offers/${o.applicationId}/letter`} className="inline-flex items-center gap-2 text-[15px] text-brand-strong underline"><FileText size={16} aria-hidden />Read the offer letter (PDF)</a>;
  if (o.state === "ACCEPTED") return <p className="mt-5 border-t border-line pt-4 text-[15px] text-ink"><PartyPopper size={17} aria-hidden className="mr-2 inline text-success" />You accepted this offer{o.signedName ? ` as ${o.signedName}` : ""}. {letter}</p>;
  if (o.state === "DECLINED") return <p className="mt-5 border-t border-line pt-4 text-[15px] text-ink">You declined this offer. {letter}</p>;
  return (
    <div className="mt-5 border-t border-line pt-4">
      <p className="inline-flex items-center gap-2 text-[16px] font-medium text-ink"><PartyPopper size={18} aria-hidden className="text-brand-strong" />You have an offer from {o.organisation}</p>
      <dl className="mt-2 grid gap-1 text-[15px] text-ink sm:grid-cols-[150px_1fr]">
        <dt className="text-muted">Position</dt><dd>{o.jobTitle}</dd><dt className="text-muted">Pay</dt><dd>{o.amountText}</dd>
        <dt className="text-muted">Start date</dt><dd>{o.startDate ?? "To be agreed"}</dd><dt className="text-muted">Reply by</dt><dd>{o.validUntil ?? "As soon as you can"}</dd>
        {o.terms ? <><dt className="text-muted">Other terms</dt><dd className="whitespace-pre-wrap">{o.terms}</dd></> : null}
      </dl>
      <p className="mt-3">{letter}</p>
      {o.expired ? <p role="alert" className="mt-3 text-[14px] text-danger">The reply-by date has passed. Please contact the hiring team.</p> : mode === null ? (
        <div className="mt-4 flex flex-wrap gap-3">
          <button type="button" onClick={() => setMode("accept")} className={`${btn} bg-action text-on-action hover:bg-action-hover`}>Accept the offer</button>
          <button type="button" onClick={() => setMode("decline")} className={`${btn} border border-line text-ink hover:bg-tint`}>Decline</button>
        </div>
      ) : (
        <form className="mt-4 grid max-w-[520px] gap-3" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); setError(null); start(async () => { const r = await respondOfferAction(o.applicationId, mode === "accept" ? { decision: "accept", typedName: String(f.get("name") ?? "") } : { decision: "decline", reason: String(f.get("reason") ?? "") }); if (!r.ok) return setError(r.error); router.refresh(); }); }}>
          {mode === "accept" ? (
            <>
              <label className="text-[14px] text-ink" htmlFor={`of-${o.applicationId}`}>To accept, type your full name as it appears in this letter</label>
              <input id={`of-${o.applicationId}`} name="name" required autoComplete="name" className="h-11 border border-line bg-surface px-3 text-[15px] text-ink" />
              <p className="text-[13px] text-muted">By typing your name you accept this offer. It is recorded with the date and time.</p>
            </>
          ) : (
            <>
              <label className="text-[14px] text-ink" htmlFor={`of-${o.applicationId}`}>Anything you would like to tell us? (optional)</label>
              <textarea id={`of-${o.applicationId}`} name="reason" rows={3} maxLength={500} className="border border-line bg-surface px-3 py-2 text-[15px] text-ink" />
            </>
          )}
          {error ? <p role="alert" className="text-[14px] text-danger">{error}</p> : null}
          <div className="flex gap-3"><button type="submit" disabled={pending} className={`${btn} ${mode === "accept" ? "bg-action text-on-action hover:bg-action-hover" : "bg-danger text-white"} disabled:opacity-60`}>{mode === "accept" ? "Accept the offer" : "Decline the offer"}</button><button type="button" onClick={() => setMode(null)} className={`${btn} border border-line text-ink hover:bg-tint`}>Back</button></div>
        </form>
      )}
    </div>
  );
}
