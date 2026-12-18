"use client";
import { Check, X } from "lucide-react";
import { useState, useTransition } from "react";
import { decideAnnouncementAction } from "@/app/(app)/announcements/actions";

export function DecideAnnouncement({ id }: { id: string }) {
  const [pending, start] = useTransition();
  const [rejecting, setRejecting] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const run = (decision: "PUBLISHED" | "REJECTED") => start(async () => { const r = await decideAnnouncementAction(id, decision, note); if (r.error) setError(r.error); });
  const btn = "inline-flex h-10 items-center gap-2 rounded-control px-4 text-[15px] disabled:opacity-60";
  return (
    <div className="mt-3 flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={pending} onClick={() => run("PUBLISHED")} className={`${btn} bg-action text-on-action hover:bg-action-hover`}><Check size={16} aria-hidden />Approve and publish</button>
        <button type="button" disabled={pending} onClick={() => setRejecting((v) => !v)} className={`${btn} bg-danger text-white hover:bg-[#98201f]`}><X size={16} aria-hidden />Not approved</button>
      </div>
      {rejecting ? (
        <div className="flex flex-col gap-2">
          <label htmlFor={`note-${id}`} className="text-[13px] font-medium text-ink">Why? The author will see this.</label>
          <input id={`note-${id}`} value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} className="h-11 max-w-[480px] rounded-control border border-line bg-surface px-3 text-[15px]" />
          <button type="button" disabled={pending} onClick={() => run("REJECTED")} className={`${btn} w-fit bg-danger text-white hover:bg-[#98201f]`}>Send back</button>
        </div>
      ) : null}
      {error ? <p role="alert" className="text-[13px] text-danger">{error}</p> : null}
    </div>
  );
}
