"use client";
import { useActionState } from "react";
import { preparePayrollAction, type SalaryState } from "@/app/(app)/salary/actions";

export function PrepareForm({ month, max }: { month: string; max: string }) {
  const [state, run, pending] = useActionState<SalaryState, FormData>(preparePayrollAction, {});
  return (
    <form action={run} className="flex flex-wrap items-end gap-3">
      <div><label htmlFor="pr-month" className="mb-1.5 block text-[13px] font-medium text-ink">Month</label><input id="pr-month" name="month" type="month" required defaultValue={month} max={max} className="h-11 rounded-control border border-line bg-surface px-3 text-[15px] text-ink outline-none focus:border-brand" /></div>
      <button type="submit" disabled={pending} className="inline-flex h-11 items-center rounded-control bg-action px-5 text-[15px] font-medium text-on-action hover:bg-action-hover disabled:bg-chrome disabled:text-muted">{pending ? "Working it out…" : "Prepare payroll"}</button>
      {state.error ? <p role="alert" className="w-full text-[14px] text-danger">{state.error}</p> : null}
    </form>
  );
}
