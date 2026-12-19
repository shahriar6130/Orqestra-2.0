import { AudioLines } from "lucide-react";

/** A picture of what the interview feels like, for the landing page. Static and decorative; nothing here is real data. */
export function InterviewPreview() {
  return (
    <div aria-hidden className="relative mx-auto w-full max-w-md">
      <div className="relative overflow-hidden border border-line bg-surface/90 p-7 shadow-float backdrop-blur">
        <div className="flex items-center gap-4">
          <div className="iv-orb" data-size="sm" data-state="speaking"><span /><span /><span /><AudioLines size={24} strokeWidth={1.5} /></div>
          <div><p className="font-display text-[20px] text-ink">Orqestra interviewer</p><p className="flex items-center gap-2 text-[13px] text-muted"><span className="wave-bars"><i /><i /><i /><i /><i /><i /><i /></span>Speaking</p></div>
        </div>
        <p className="mt-6 font-display text-[24px] leading-8 text-ink">Tell me about a project you are proud of. What was your part in it?</p>
        <div className="mt-6 flex gap-1.5"><span className="h-1.5 flex-1 bg-brand-strong" /><span className="h-1.5 flex-1 bg-brand" /><span className="h-1.5 flex-1 bg-chip" /><span className="h-1.5 flex-1 bg-chip" /></div>
        <p className="mt-2 text-[13px] text-muted">Question 2 of 4</p>
      </div>
      <p className="ml-auto -mt-3 w-[88%] border border-line bg-tint px-5 py-4 text-[15px] leading-6 text-ink shadow-float">I led the checkout redesign. Conversions went up and support tickets went down…</p>
    </div>
  );
}
