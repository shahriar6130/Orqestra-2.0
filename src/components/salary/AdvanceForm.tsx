"use client";
import { useActionState } from "react";
import { requestAdvanceAction, type SalaryState } from "@/app/(app)/salary/actions";
import { fmtMoney } from "@/lib/salary";

const field = "w-full rounded-control border border-line bg-surface px-3 text-[15px] text-ink outline-none focus:border-brand";
const label = "mb-1.5 block text-[13px] font-medium text-ink";

export function AdvanceForm({ basic }: { basic: number }) {
  const [state, run, pending] = useActionState<SalaryState, FormData>(requestAdvanceAction, {});
  return (
    <form action={run} className="flex max-w-[640px] flex-col gap-4">
      <p className="text-[14px] text-muted">You can ask for up to {fmtMoney(basic * 3)} (three months of basic). It is taken from your pay in equal monthly instalments.</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <div><label htmlFor="ad-amount" className={label}>Amount (৳)</label><input id="ad-amount" name="amount" required inputMode="numeric" className={`${field} h-11 tabular-nums`} /></div>
        <div><label htmlFor="ad-inst" className={label}>Repay over (months)</label><select id="ad-inst" name="installments" defaultValue="6" className={`${field} h-11`}>{Array.from({ length: 12 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}</select></div>
      </div>
      <div><label htmlFor="ad-why" className={label}>What is it for?</label><textarea id="ad-why" name="reason" required minLength={5} maxLength={500} rows={2} className={`${field} py-2`} /></div>
      {state.error ? <p role="alert" className="text-[14px] text-danger">{state.error}</p> : null}
      {state.ok ? <p role="status" className="text-[14px] text-success">{state.ok}</p> : null}
      <button type="submit" disabled={pending} className="inline-flex h-11 w-fit items-center rounded-control bg-action px-5 text-[15px] font-medium text-on-action hover:bg-action-hover disabled:bg-chrome disabled:text-muted">{pending ? "Sending…" : "Ask for an advance"}</button>
    </form>
  );
}
