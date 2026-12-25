import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { AdjustmentForm } from "@/components/salary/AdjustmentForm";
import { DoButton, NoteButton } from "@/components/salary/Do";
import { RunState, Tile } from "@/components/salary/parts";
import { Card } from "@/components/ui/Card";
import { NoAccess } from "@/components/ui/NoAccess";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusPill } from "@/components/ui/Status";
import { fmtDateTime } from "@/lib/format";
import { ADJUSTMENT_LABEL, fmtMoney, METHOD_LABEL } from "@/lib/salary";
import { Forbidden } from "@/server/guard";
import { getPayrollRun } from "@/server/salary";
import { decidePayrollAction, recalculateAction, removeAdjustmentAction } from "../../actions";

export const instant = false;

const ACCOUNT = { none: <StatusPill tone="danger">No account</StatusPill>, unverified: <StatusPill tone="warning">Not confirmed</StatusPill>, verified: <StatusPill tone="success">Confirmed</StatusPill> } as const;

export default async function RunPage({ params }: { params: Promise<{ month: string }> }) {
  await connection();
  const { month } = await params;
  let v;
  try { v = await getPayrollRun(month); } catch (e) { if (e instanceof Forbidden) return <NoAccess />; throw e; }
  if (!v) notFound();
  const { run, slips, missing, viewer } = v;
  const deductions = slips.reduce((s, x) => s + x.totalDeductions, 0);
  return (
    <div className="flex flex-col gap-6">
      <Link href="/salary/payroll" className="inline-flex min-h-9 w-fit items-center gap-2 text-sm text-brand-strong hover:underline"><ArrowLeft size={14} aria-hidden />Payroll</Link>
      <PageHeader title={`Payroll, ${run.monthLabel}`} description={<span className="flex flex-wrap items-center gap-x-4 gap-y-1"><RunState state={run.state} /><span>{run.workingDays} working days</span><span>Prepared by {run.preparedBy}</span>{run.approvedBy ? <span>Approved by {run.approvedBy}{run.approvedAt ? `, ${fmtDateTime(run.approvedAt)}` : ""}</span> : null}{run.paidAt ? <span>Paid {fmtDateTime(run.paidAt)}{run.paidBy ? ` by ${run.paidBy}` : ""}{run.paymentRef ? `, ref ${run.paymentRef}` : ""}</span> : null}</span>} />
      <Card>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-5">
          <Tile label="People" value={run.slips} />
          <Tile label="Gross" value={fmtMoney(run.gross)} />
          <Tile label="Deductions" value={fmtMoney(deductions)} />
          <Tile label="Net pay" value={fmtMoney(run.net)} sub="what goes to people" />
          <Tile label="Need attention" value={run.flagged} tone={run.flagged ? "danger" : undefined} sub={run.flagged ? "fix before approving" : undefined} />
        </div>
        <div className="mt-5 flex flex-wrap items-start gap-3 border-t border-line pt-4">
          {viewer.canEdit ? <DoButton label="Recalculate from the latest data" action={recalculateAction.bind(null, run.month)} /> : null}
          {viewer.canApprove ? <DoButton tone="primary" label="Approve this run" action={decidePayrollAction.bind(null, run.month, "approve", "")} /> : null}
          {viewer.canEdit && !viewer.isSuper ? <span className="self-center text-[14px] text-muted">Check the numbers, then the Super Admin approves.</span> : null}
          {viewer.canEdit ? <DoButton tone="danger" label="Delete this draft" confirm="Delete this draft run? Bonuses and fines you added to it are lost." action={decidePayrollAction.bind(null, run.month, "delete", "")} /> : null}
          {viewer.canPay ? <NoteButton tone="primary" label="Mark as paid" noteLabel="Payment reference, like a bank batch number" submitLabel="Mark as paid" action={decidePayrollAction.bind(null, run.month, "pay")} /> : null}
          {run.state === "APPROVED" && viewer.isSuper ? <DoButton label="Reopen as a draft" confirm="Reopen this run? It goes back to a draft and has to be approved again." action={decidePayrollAction.bind(null, run.month, "reopen", "")} /> : null}
        </div>
      </Card>

      {missing.length ? (
        <p role="status" className="rounded-card border border-warning bg-surface px-4 py-3 text-[14px] text-ink">{missing.length} {missing.length === 1 ? "person has" : "people have"} no approved salary for this month and {missing.length === 1 ? "is" : "are"} not in this run: {missing.map((m, i) => <span key={m.employeeId}>{i ? ", " : ""}<Link href={`/salary/people/${m.employeeId}`} className="text-brand-strong hover:underline">{m.name}</Link></span>)}. Set a salary, then recalculate.</p>
      ) : null}

      <Card>
        <h2 className="mb-1 text-[17px] font-semibold text-ink">Payslips <span className="font-normal text-muted tabular-nums">({slips.length})</span></h2>
        <ul className="divide-y divide-line">
          {slips.map((s) => (
            <li key={s.id} data-testid="run-slip">
              <details className="group py-3">
                <summary className="grid cursor-pointer list-none grid-cols-[minmax(0,1.6fr)_repeat(3,minmax(0,1fr))] items-center gap-3 text-[15px] marker:content-none [&::-webkit-details-marker]:hidden sm:grid-cols-[minmax(0,1.6fr)_repeat(4,minmax(0,1fr))]">
                  <span className="min-w-0"><span className="block truncate font-medium text-ink">{s.name}</span><span className="block truncate text-[13px] text-muted">{s.title}</span></span>
                  <span className="hidden text-[14px] text-muted tabular-nums sm:block">{s.presentDays + s.paidLeaveDays}/{s.employedDays} days</span>
                  <span className="text-right tabular-nums">{fmtMoney(s.gross)}</span>
                  <span className="text-right tabular-nums text-muted">−{fmtMoney(s.totalDeductions)}</span>
                  <span className={`text-right font-semibold tabular-nums ${s.net < 0 ? "text-danger" : "text-ink"}`}>{fmtMoney(s.net)}</span>
                </summary>
                <div className="mt-3 grid gap-5 border-t border-line pt-3 md:grid-cols-3">
                  <div>
                    <p className="mb-1 text-[13px] font-medium text-muted">Pay</p>
                    <dl className="flex flex-col gap-1 text-[14px]">
                      <Row k="Basic" v={fmtMoney(s.basic)} />
                      {s.earnings.map((l) => <Row key={l.name} k={l.name} v={fmtMoney(l.amount)} />)}
                      {s.notEmployedCut ? <Row k="Before joining or after leaving" v={`−${fmtMoney(s.notEmployedCut)}`} /> : null}
                      {s.adjustments.filter((a) => a.amount > 0).map((a, i) => <Row key={`a${i}`} k={`${ADJUSTMENT_LABEL[a.kind]}: ${a.label}`} v={fmtMoney(a.amount)} />)}
                    </dl>
                  </div>
                  <div>
                    <p className="mb-1 text-[13px] font-medium text-muted">Taken off</p>
                    <dl className="flex flex-col gap-1 text-[14px]">
                      {s.deductions.map((l) => <Row key={l.name} k={l.name} v={`−${fmtMoney(l.amount)}`} />)}
                      {s.unpaidCut ? <Row k={`Absent or unpaid leave (${s.absentDays + s.unpaidLeaveDays} day${s.absentDays + s.unpaidLeaveDays === 1 ? "" : "s"})`} v={`−${fmtMoney(s.unpaidCut)}`} /> : null}
                      {s.advanceRepayment ? <Row k="Salary advance instalment" v={`−${fmtMoney(s.advanceRepayment)}`} /> : null}
                      {s.adjustments.map((a, i) => a.amount < 0 ? <Row key={`d${i}`} k={a.label} v={`−${fmtMoney(-a.amount)}`} /> : null)}
                    </dl>
                  </div>
                  <div>
                    <p className="mb-1 text-[13px] font-medium text-muted">Attendance and account</p>
                    <dl className="flex flex-col gap-1 text-[14px]">
                      <Row k="Present" v={`${s.presentDays} of ${s.employedDays}`} />
                      <Row k="Paid leave" v={String(s.paidLeaveDays)} />
                      <Row k="Unpaid leave" v={String(s.unpaidLeaveDays)} />
                      <Row k="Absent" v={String(s.absentDays)} />
                      <Row k="Paid by" v={s.method ? METHOD_LABEL[s.method] : "-"} />
                    </dl>
                    <p className="mt-2">{ACCOUNT[s.account]}</p>
                  </div>
                </div>
                {s.flags.length ? <p role="alert" className="mt-3 text-[14px] text-danger">{s.flags.join(" ")}</p> : null}
                {viewer.canEdit ? (
                  <div className="mt-4 flex flex-col gap-3 border-t border-line pt-3">
                    {s.adjustments.length ? (
                      <ul className="flex flex-col gap-1.5">
                        {s.adjustments.map((a, i) => (
                          <li key={i} className="flex flex-wrap items-center gap-2 text-[14px]"><span className="text-ink">{ADJUSTMENT_LABEL[a.kind]}: {a.label}</span><span className="tabular-nums text-muted">{a.amount < 0 ? "−" : "+"}{fmtMoney(Math.abs(a.amount))}</span><DoButton small label="Remove" action={removeAdjustmentAction.bind(null, s.id, i)} /></li>
                        ))}
                      </ul>
                    ) : null}
                    <AdjustmentForm slipId={s.id} />
                  </div>
                ) : null}
                <p className="mt-3"><Link href={`/salary/payslips/${s.id}`} className="text-[14px] text-brand-strong hover:underline">Open the payslip</Link>{" · "}<Link href={`/salary/people/${s.employeeId}`} className="text-[14px] text-brand-strong hover:underline">Pay record</Link></p>
              </details>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return <div className="flex justify-between gap-3"><dt className="text-muted">{k}</dt><dd className="tabular-nums text-ink">{v}</dd></div>;
}
