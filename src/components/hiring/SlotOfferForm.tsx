"use client";
// "Let the candidate choose": offer a few times and the candidate picks one on their applications page.
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { cancelSlotsAction, offerSlotsAction } from "@/app/(app)/hiring/letter-actions";
import { Button } from "@/components/ui/Button";
import { inputCls, labelCls } from "./fields";

type Person = { id: string; name: string; role: string; upcoming: number };
export type SlotStatus = { id: string; slots: string[]; mode: string; interviewerNames: string[]; state: string; chosenAt: string | null; interviewAt: string | null } | null;
const dhaka = (iso: string) => new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dhaka", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

export function SlotOfferForm({ applicationId, people, status }: { applicationId: string; people: Person[]; status: SlotStatus }) {
  const router = useRouter();
  const [count, setCount] = useState(3);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (status?.state === "BOOKED") return <p className="text-[14px] text-ink">The candidate chose <strong>{status.interviewAt ? dhaka(status.interviewAt) : "a time"}</strong> (Dhaka time). The interview is in the list above.</p>;
  if (status?.state === "OPEN") return (
    <div className="space-y-2 text-[14px] text-ink">
      <p>Waiting for the candidate to choose one of: {status.slots.map(dhaka).join(" · ")} (Dhaka time), with {status.interviewerNames.join(", ")}.</p>
      <Button type="button" variant="secondary" disabled={pending} onClick={() => start(async () => { await cancelSlotsAction(applicationId, status.id); router.refresh(); })}>Withdraw these times</Button>
    </div>
  );
  return (
    <form className="space-y-4" onSubmit={(e) => {
      e.preventDefault(); const f = new FormData(e.currentTarget); setError(null);
      start(async () => {
        const r = await offerSlotsAction({ applicationId, slots: f.getAll("slot").map(String), interviewerIds: f.getAll("interviewer").map(String), mode: String(f.get("mode") ?? "video"), meetingDetails: String(f.get("details") ?? "") });
        if (!r.ok) return setError(r.error); router.refresh();
      });
    }}>
      <p className="text-[14px] text-muted">Offer 2 to 5 times. The candidate is emailed and picks one on their My applications page; the interview is then booked and everyone is told.</p>
      <div className="grid gap-3 sm:grid-cols-3">
        {Array.from({ length: count }, (_, i) => <div key={i}><label className={labelCls} htmlFor={`sl-${i}`}>Time {i + 1} (Dhaka)</label><input id={`sl-${i}`} name="slot" type="datetime-local" required={i < 2} className={inputCls} /></div>)}
      </div>
      {count < 5 ? <button type="button" onClick={() => setCount((c) => Math.min(5, c + 1))} className="rounded-control border border-line px-3 py-1.5 text-[14px] text-ink hover:bg-tint">Add another time</button> : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <div><label className={labelCls} htmlFor="sl-mode">Format</label><select id="sl-mode" name="mode" defaultValue="video" className={inputCls}><option value="video">Video call</option><option value="onsite">On site</option><option value="phone">Phone</option></select></div>
        <div><label className={labelCls} htmlFor="sl-details">Meeting link or address</label><input id="sl-details" name="details" maxLength={1000} className={inputCls} /></div>
      </div>
      <fieldset><legend className={labelCls}>Interviewers (up to 5)</legend>
        <ul className="grid gap-2 sm:grid-cols-2">{people.map((p) => <li key={p.id}><label className="flex items-center gap-2 text-[14px] text-ink"><input type="checkbox" name="interviewer" value={p.id} /><span>{p.name}</span><span className="text-[13px] text-muted">{p.upcoming} in 14 days</span></label></li>)}</ul>
      </fieldset>
      {error ? <p role="alert" className="text-[14px] text-danger">{error}</p> : null}
      <Button type="submit" disabled={pending}>Offer these times to the candidate</Button>
    </form>
  );
}
