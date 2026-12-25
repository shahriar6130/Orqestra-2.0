"use client";
// Offer section on the application page (M15). Owner: Person C. A step indicator from Draft to Accepted or Declined
// (design 8); Approve and Reject are shown only to approvers; amounts in ৳ and hidden from roles that may not read them.
import { Check } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { offerStepAction, type OfferActionResult } from "@/app/(app)/hiring/actions";
import { Button } from "@/components/ui/Button";
import { inputCls, labelCls, textareaCls } from "./fields";

type Step = { key: string; label: string; status: "done" | "current" | "todo" };
export type OfferView = {
  id: string; state: string; currency: string; amount: string | null; amountText: string; hidden: boolean; createdBy: string | null;
  approvals: { id: string; name: string; state: string; note: string | null }[];
  lastRejection: { name: string; note: string | null } | null;
  canEdit: boolean; canManage: boolean; canDecide: boolean;
};

function Steps({ steps }: { steps: Step[] }) {
  return (
    <ol aria-label="Offer progress" className="flex flex-wrap items-center gap-2">
      {steps.map((s, i) => (
        <li key={s.key} className="flex items-center gap-2" aria-current={s.status === "current" ? "step" : undefined}>
          <span
            className={`inline-flex size-6 items-center justify-center rounded-full text-[12px] font-semibold ${
              s.status === "done" ? "bg-brand text-on-action" : s.status === "current" ? "border-2 border-brand text-brand-strong" : "border border-line text-muted"
            }`}
          >
            {s.status === "done" ? <Check size={14} aria-hidden /> : i + 1}
          </span>
          <span className={`text-[14px] ${s.status === "todo" ? "text-muted" : "font-medium text-ink"}`}>
            {s.label}
            <span className="sr-only">{s.status === "done" ? " (done)" : s.status === "current" ? " (current step)" : ""}</span>
          </span>
          {i < steps.length - 1 ? <span aria-hidden className="mx-1 h-px w-6 bg-line" /> : null}
        </li>
      ))}
    </ol>
  );
}

function AmountForm({ initial, submitLabel, onSave, pending }: { initial?: { currency: string; amount: string }; submitLabel: string; onSave: (c: string, a: string) => void; pending: boolean }) {
  return (
    <form
      className="grid gap-3 sm:grid-cols-[140px_1fr_auto] sm:items-end"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        onSave(String(fd.get("currency")), String(fd.get("amount")));
      }}
    >
      <div>
        <label className={labelCls} htmlFor="of-currency">Currency</label>
        <select id="of-currency" name="currency" defaultValue={initial?.currency ?? "BDT"} className={inputCls}>
          <option value="BDT">Taka (৳)</option>
          <option value="USD">US dollar ($)</option>
        </select>
      </div>
      <div>
        <label className={labelCls} htmlFor="of-amount">Monthly salary</label>
        <input id="of-amount" name="amount" inputMode="decimal" required defaultValue={initial?.amount ?? ""} placeholder="85,000" className={inputCls} />
      </div>
      <Button type="submit" disabled={pending}>{submitLabel}</Button>
    </form>
  );
}

export function OfferPanel({ applicationId, offer, steps, canCreate, createHint, canInvite, acceptedPrefill }: { applicationId: string; offer: OfferView | null; steps: Step[]; canCreate: boolean; createHint: string | null; canInvite: boolean; acceptedPrefill?: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [prefill, setPrefill] = useState<string | null>(acceptedPrefill ?? null);
  const [rejecting, setRejecting] = useState(false);
  const [pending, start] = useTransition();

  function run(step: Parameters<typeof offerStepAction>[1]) {
    setError(null);
    start(async () => {
      const r: OfferActionResult = await offerStepAction(applicationId, step);
      if (!r.ok) return setError(r.error);
      setRejecting(false);
      if (r.warning) { setError(r.warning); setPrefill(r.prefillUrl ?? null); router.refresh(); return; }
      if (r.prefillUrl && !canInvite) { setPrefill(r.prefillUrl); router.refresh(); return; }
      if (r.prefillUrl) return router.push(r.prefillUrl);
      router.refresh();
    });
  }

  if (!offer) {
    return (
      <div className="space-y-3">
        {canCreate ? (
          <AmountForm submitLabel="Create draft offer" pending={pending} onSave={(currency, amount) => run({ kind: "create", currency, amount })} />
        ) : (
          <p className="text-[15px] text-muted">{createHint ?? "No offer yet."}</p>
        )}
        {error ? <p role="alert" className="text-[14px] text-danger">{error}</p> : null}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <Steps steps={steps} />
      <dl className="grid gap-x-8 gap-y-2 text-[15px] sm:grid-cols-2">
        <div><dt className="text-[13px] text-muted">Monthly salary</dt><dd className={offer.hidden ? "text-muted" : "font-medium text-ink"}>{offer.amountText}</dd></div>
        {offer.createdBy ? <div><dt className="text-[13px] text-muted">Created by</dt><dd className="text-ink">{offer.createdBy}</dd></div> : null}
      </dl>

      {offer.lastRejection ? (
        <p role="status" className="rounded-control border border-line bg-tint p-3 text-[14px] text-ink">
          Sent back by {offer.lastRejection.name}: {offer.lastRejection.note}
        </p>
      ) : null}

      {offer.approvals.length > 0 && offer.state !== "DRAFT" ? (
        <ul className="space-y-1 text-[14px]">
          {offer.approvals.map((a) => (
            <li key={a.id} className="flex justify-between gap-3">
              <span className="text-ink">{a.name}</span>
              <span className={a.state === "APPROVED" ? "text-success" : a.state === "REJECTED" ? "text-danger" : "text-muted"}>
                {a.state === "PENDING" ? "Waiting" : a.state === "APPROVED" ? "Approved" : "Rejected"}
              </span>
            </li>
          ))}
        </ul>
      ) : null}

      {offer.canEdit ? (
        <div className="space-y-3">
          <AmountForm initial={{ currency: offer.currency, amount: offer.amount ?? "" }} submitLabel="Save" pending={pending} onSave={(currency, amount) => run({ kind: "update", offerId: offer.id, currency, amount })} />
          <Button type="button" disabled={pending} onClick={() => run({ kind: "submit", offerId: offer.id })}>Send for approval</Button>
        </div>
      ) : null}

      {offer.canDecide ? (
        rejecting ? (
          <form
            className="space-y-2"
            onSubmit={(e) => {
              e.preventDefault();
              run({ kind: "decide", offerId: offer.id, decision: "REJECTED", note: String(new FormData(e.currentTarget).get("note") ?? "") });
            }}
          >
            <label className={labelCls} htmlFor="of-note">Why are you rejecting it?</label>
            <textarea id="of-note" name="note" rows={3} maxLength={1000} required className={textareaCls} />
            <div className="flex gap-3">
              <Button type="submit" variant="destructive" disabled={pending}>Reject offer</Button>
              <Button variant="destructive" onClick={() => setRejecting(false)}>Cancel</Button>
            </div>
          </form>
        ) : (
          <div className="flex flex-wrap gap-3">
            <Button type="button" disabled={pending} onClick={() => run({ kind: "decide", offerId: offer.id, decision: "APPROVED" })}>Approve</Button>
            <button type="button" disabled={pending} className="h-10 rounded-control bg-danger px-4 text-[15px] text-white hover:bg-[#98201f]" onClick={() => setRejecting(true)}>Reject</button>
          </div>
        )
      ) : null}

      {offer.canManage && offer.state === "APPROVED" ? (
        <Button type="button" disabled={pending} onClick={() => run({ kind: "sent", offerId: offer.id })}>Mark as sent</Button>
      ) : null}
      {offer.canManage && offer.state === "SENT" ? (
        <div className="flex flex-wrap gap-3">
          <Button type="button" disabled={pending} onClick={() => run({ kind: "accepted", offerId: offer.id })}>Mark as accepted</Button>
          <button type="button" disabled={pending} className="h-10 rounded-control bg-danger px-4 text-[15px] text-white hover:bg-[#98201f]" onClick={() => run({ kind: "declined", offerId: offer.id })}>Mark as declined</button>
        </div>
      ) : null}
      {offer.state === "SENT" || offer.state === "APPROVED" ? <p className="text-[13px] text-muted">Send the offer letter yourself; Orqestra records the steps but does not write the letter.</p> : null}

      {error ? <p role="alert" className="text-[14px] text-danger">{error}</p> : null}
      {prefill || acceptedPrefill ? <div className="space-y-2"><p role="status" className="text-[14px] text-ink">{canInvite ? "Continue to issue the account." : "The offer was accepted. A Super Admin must issue the company account; share this prefilled link with them securely."}</p><a href={prefill ?? acceptedPrefill} className="text-[14px] text-brand-strong underline">Prefilled employee form</a></div> : null}
    </div>
  );
}
