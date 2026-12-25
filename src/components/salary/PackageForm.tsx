"use client";
import { Plus, X } from "lucide-react";
import { useActionState, useMemo, useState } from "react";
import type { SalaryState } from "@/app/(app)/salary/actions";
import { fmtMoney, REVISION_KINDS, REVISION_LABEL, type Line } from "@/lib/salary";

const field = "w-full rounded-control border border-line bg-surface px-3 text-[15px] text-ink outline-none focus:border-brand";
const label = "mb-1.5 block text-[13px] font-medium text-ink";
type Row = { name: string; amount: string };
const num = (v: string) => { const n = Number(v.replace(/[,\s৳]/g, "")); return Number.isFinite(n) ? n : 0; };
const toLines = (rows: Row[]): Line[] => rows.filter((r) => r.name.trim() || num(r.amount)).map((r) => ({ name: r.name, amount: num(r.amount) }));

function LineEditor({ title, hint, rows, setRows, presets }: { title: string; hint: string; rows: Row[]; setRows: (r: Row[]) => void; presets: string[] }) {
  const set = (i: number, patch: Partial<Row>) => setRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-[15px] font-semibold text-ink">{title}</legend>
      <p className="text-[13px] text-muted">{hint}</p>
      {rows.map((r, i) => (
        <div key={i} className="flex items-center gap-2">
          <input aria-label={`${title} name ${i + 1}`} list={`presets-${title}`} value={r.name} onChange={(e) => set(i, { name: e.target.value })} maxLength={60} placeholder="Name" className={`${field} h-10 flex-1`} />
          <input aria-label={`${title} amount ${i + 1}`} value={r.amount} onChange={(e) => set(i, { amount: e.target.value })} inputMode="numeric" placeholder="Amount" className={`${field} h-10 w-32 text-right tabular-nums`} />
          <button type="button" aria-label={`Remove ${title.toLowerCase()} line ${i + 1}`} onClick={() => setRows(rows.filter((_, j) => j !== i))} className="inline-flex size-10 items-center justify-center rounded-control border border-line text-muted hover:bg-tint"><X size={16} aria-hidden /></button>
        </div>
      ))}
      <datalist id={`presets-${title}`}>{presets.map((p) => <option key={p} value={p} />)}</datalist>
      {rows.length < 12 ? <button type="button" onClick={() => setRows([...rows, { name: "", amount: "" }])} className="inline-flex h-9 w-fit items-center gap-1.5 rounded-control border border-line px-3 text-[14px] text-ink hover:bg-tint"><Plus size={14} aria-hidden />Add a line</button> : null}
    </fieldset>
  );
}

/** Set or change someone's salary. The totals update as you type. */
export function PackageForm({ action, start, needsApproval, today }: { action: (prev: SalaryState, form: FormData) => Promise<SalaryState>; start: { basic: number; earnings: Line[]; deductions: Line[] } | null; needsApproval: boolean; today: string }) {
  const [state, run, pending] = useActionState<SalaryState, FormData>(action, {});
  const [basic, setBasic] = useState(start ? String(start.basic) : "");
  const [earn, setEarn] = useState<Row[]>(start?.earnings.length ? start.earnings.map((l) => ({ name: l.name, amount: String(l.amount) })) : [{ name: "House rent", amount: "" }, { name: "Medical", amount: "" }]);
  const [ded, setDed] = useState<Row[]>(start?.deductions.length ? start.deductions.map((l) => ({ name: l.name, amount: String(l.amount) })) : []);
  const t = useMemo(() => { const g = num(basic) + toLines(earn).reduce((s, l) => s + l.amount, 0); const d = toLines(ded).reduce((s, l) => s + l.amount, 0); return { gross: g, deductions: d, net: g - d }; }, [basic, earn, ded]);
  return (
    <form action={run} className="flex max-w-[760px] flex-col gap-5">
      <input type="hidden" name="earnings" value={JSON.stringify(toLines(earn))} />
      <input type="hidden" name="deductions" value={JSON.stringify(toLines(ded))} />
      <div className="grid gap-4 sm:grid-cols-3">
        <div><label htmlFor="pk-basic" className={label}>Basic salary (৳ a month)</label><input id="pk-basic" name="basic" required inputMode="numeric" value={basic} onChange={(e) => setBasic(e.target.value)} className={`${field} h-11 tabular-nums`} /></div>
        <div><label htmlFor="pk-from" className={label}>Starts on</label><input id="pk-from" name="effectiveFrom" type="date" required defaultValue={today} className={`${field} h-11`} /></div>
        <div><label htmlFor="pk-kind" className={label}>What kind of change</label><select id="pk-kind" name="kind" defaultValue={start ? "INCREMENT" : "HIRE"} className={`${field} h-11`}>{REVISION_KINDS.map((k) => <option key={k} value={k}>{REVISION_LABEL[k]}</option>)}</select></div>
      </div>
      <LineEditor title="Allowances" hint="Paid every month on top of the basic: house rent, medical, conveyance." rows={earn} setRows={setEarn} presets={["House rent", "Medical", "Conveyance", "Mobile", "Meal", "Festival bonus (fixed)"]} />
      <LineEditor title="Deductions" hint="Taken every month: provident fund, income tax, insurance." rows={ded} setRows={setDed} presets={["Provident fund", "Income tax", "Insurance", "Loan repayment"]} />
      <div><label htmlFor="pk-why" className={label}>Reason{needsApproval ? " (the Super Admin will read this)" : ""}</label><textarea id="pk-why" name="reason" rows={2} maxLength={500} className={`${field} py-2`} placeholder="Annual review, promotion to senior engineer, offer letter..." /></div>
      <dl className="grid grid-cols-3 gap-3 border-y border-line py-3 text-[15px]" aria-label="Totals">
        <div><dt className="text-[13px] text-muted">Gross a month</dt><dd className="font-semibold text-ink tabular-nums">{fmtMoney(t.gross)}</dd></div>
        <div><dt className="text-[13px] text-muted">Deductions</dt><dd className="font-semibold text-ink tabular-nums">{fmtMoney(t.deductions)}</dd></div>
        <div><dt className="text-[13px] text-muted">Take-home before leave and bonuses</dt><dd className={`font-semibold tabular-nums ${t.net < 0 ? "text-danger" : "text-ink"}`}>{fmtMoney(t.net)}</dd></div>
      </dl>
      {state.error ? <p role="alert" className="text-[14px] text-danger">{state.error}</p> : null}
      {state.ok ? <p role="status" className="text-[14px] text-success">{state.ok}</p> : null}
      <button type="submit" disabled={pending} className="inline-flex h-11 w-fit items-center rounded-control bg-action px-5 text-[15px] font-medium text-on-action hover:bg-action-hover disabled:bg-chrome disabled:text-muted">{pending ? "Saving…" : needsApproval ? "Send for approval" : "Save salary"}</button>
    </form>
  );
}
