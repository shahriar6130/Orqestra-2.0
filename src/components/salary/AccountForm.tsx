"use client";
import { useActionState, useState } from "react";
import { savePaymentAccountAction, type SalaryState } from "@/app/(app)/salary/actions";
import { ACCOUNT_METHODS, METHOD_LABEL, type AccountMethod } from "@/lib/salary";

const field = "w-full rounded-control border border-line bg-surface px-3 text-[15px] text-ink outline-none focus:border-brand";
const label = "mb-1.5 block text-[13px] font-medium text-ink";

/** Where the person is paid. Only they can read the full number back; everyone else sees the last four digits. */
export function AccountForm({ start }: { start: { method: AccountMethod; bankName: string | null; branch: string | null; accountName: string; accountNumber: string } | null }) {
  const [state, run, pending] = useActionState<SalaryState, FormData>(savePaymentAccountAction, {});
  const [method, setMethod] = useState<AccountMethod>(start?.method ?? "BANK");
  return (
    <form action={run} className="flex max-w-[640px] flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div><label htmlFor="ac-method" className={label}>Paid by</label><select id="ac-method" name="method" value={method} onChange={(e) => setMethod(e.target.value as AccountMethod)} className={`${field} h-11`}>{ACCOUNT_METHODS.map((m) => <option key={m} value={m}>{METHOD_LABEL[m]}</option>)}</select></div>
        <div><label htmlFor="ac-name" className={label}>Name on the account</label><input id="ac-name" name="accountName" required minLength={2} maxLength={80} defaultValue={start?.accountName} className={`${field} h-11`} /></div>
      </div>
      {method === "BANK" ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <div><label htmlFor="ac-bank" className={label}>Bank</label><input id="ac-bank" name="bankName" required maxLength={80} defaultValue={start?.bankName ?? ""} className={`${field} h-11`} /></div>
          <div><label htmlFor="ac-branch" className={label}>Branch (optional)</label><input id="ac-branch" name="branch" maxLength={80} defaultValue={start?.branch ?? ""} className={`${field} h-11`} /></div>
        </div>
      ) : null}
      {method !== "CASH" ? <div><label htmlFor="ac-num" className={label}>{method === "BANK" ? "Account number" : `${METHOD_LABEL[method]} mobile number`}</label><input id="ac-num" name="accountNumber" required inputMode="numeric" maxLength={40} defaultValue={start?.accountNumber} autoComplete="off" className={`${field} h-11 tabular-nums`} /></div> : <p className="text-[14px] text-muted">Your pay will be handed to you in cash on payday.</p>}
      {state.error ? <p role="alert" className="text-[14px] text-danger">{state.error}</p> : null}
      {state.ok ? <p role="status" className="text-[14px] text-success">{state.ok}</p> : null}
      <button type="submit" disabled={pending} className="inline-flex h-11 w-fit items-center rounded-control bg-action px-5 text-[15px] font-medium text-on-action hover:bg-action-hover disabled:bg-chrome disabled:text-muted">{pending ? "Saving…" : "Save account"}</button>
    </form>
  );
}
