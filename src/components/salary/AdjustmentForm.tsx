"use client";
import { useActionState } from "react";
import { addAdjustmentAction, type SalaryState } from "@/app/(app)/salary/actions";
import { ADJUSTMENT_KINDS, ADJUSTMENT_LABEL } from "@/lib/salary";

const field = "rounded-control border border-line bg-surface px-3 text-[14px] text-ink outline-none focus:border-brand";

/** A one-off line on one payslip: a bonus, overtime, a reimbursement, or a fine. */
export function AdjustmentForm({ slipId }: { slipId: string }) {
  const [state, run, pending] = useActionState<SalaryState, FormData>(addAdjustmentAction.bind(null, slipId), {});
  return (
    <form action={run} className="flex flex-wrap items-end gap-2" aria-label="Add an adjustment">
      <label className="flex flex-col gap-1 text-[12px] text-muted">Kind<select name="kind" defaultValue="BONUS" className={`${field} h-9`}>{ADJUSTMENT_KINDS.map((k) => <option key={k} value={k}>{ADJUSTMENT_LABEL[k]}</option>)}</select></label>
      <label className="flex min-w-[160px] flex-1 flex-col gap-1 text-[12px] text-muted">What for<input name="label" required maxLength={60} className={`${field} h-9`} placeholder="Eid bonus" /></label>
      <label className="flex flex-col gap-1 text-[12px] text-muted">Amount (৳)<input name="amount" required inputMode="numeric" className={`${field} h-9 w-28 text-right tabular-nums`} /></label>
      <button type="submit" disabled={pending} className="inline-flex h-9 items-center rounded-control bg-action px-3 text-[14px] font-medium text-on-action hover:bg-action-hover disabled:opacity-60">{pending ? "Adding…" : "Add"}</button>
      {state.error ? <p role="alert" className="w-full text-[13px] text-danger">{state.error}</p> : null}
    </form>
  );
}
