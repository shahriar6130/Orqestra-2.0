import { ArrowLeft, Download } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { PrintButton } from "@/components/salary/PrintButton";
import { NoAccess } from "@/components/ui/NoAccess";
import { fmtDateTime } from "@/lib/format";
import { ADJUSTMENT_LABEL, fmtMoney } from "@/lib/salary";
import { Forbidden } from "@/server/guard";
import { getPayslip } from "@/server/salary";

export const instant = false;

const th = "py-1.5 text-[13px] font-medium text-muted";

// A payslip as a document: who, which month, what was paid and what was taken off. Prints cleanly.
export default async function PayslipPage({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  let s;
  try { s = await getPayslip(id); } catch (e) { if (e instanceof Forbidden) return <NoAccess />; throw e; }
  if (!s) notFound();
  const row = (k: string, v: string, key: string, strong = false) => <tr key={key} className={strong ? "font-semibold text-ink" : "text-ink"}><td className="py-1.5 pr-4">{k}</td><td className="py-1.5 text-right tabular-nums">{v}</td></tr>;
  const a = s.attendance;
  const unpaid = a.absentDays + a.unpaidLeaveDays;
  return (
    <div className="flex flex-col gap-5">
      <style>{`@media print { nav[aria-label="Main"], [data-print-hide] { display: none !important; } main { padding: 0 !important; overflow: visible !important; } }`}</style>
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden" data-print-hide>
        <Link href="/salary" className="inline-flex min-h-9 items-center gap-2 text-sm text-brand-strong hover:underline"><ArrowLeft size={14} aria-hidden />Salary</Link>
        <div className="flex flex-wrap gap-2"><a href={`/api/salary/payslips/${s.id}`} className="inline-flex h-10 items-center gap-2 rounded-control bg-action px-4 text-[15px] font-medium text-on-action hover:bg-action-hover"><Download size={16} aria-hidden />Download PDF</a><PrintButton /></div>
      </div>
      <article aria-label={`Payslip for ${s.monthLabel}`} className="max-w-[720px] rounded-card border border-line bg-surface p-8 print:border-0 print:p-0" data-testid="payslip">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-4">
          <div><h1 className="text-[26px] leading-tight text-ink">Payslip</h1><p className="text-[15px] text-muted">{s.monthLabel}</p></div>
          <div className="text-right text-[14px] text-muted"><p className="text-[16px] font-medium text-ink">{s.person.name}</p><p>{s.person.title}{s.person.department ? `, ${s.person.department}` : ""}</p><p>Joined {s.person.startDate}</p></div>
        </header>
        {s.state !== "PAID" ? <p role="status" className="mt-4 rounded-control border border-warning px-3 py-2 text-[14px] text-ink">This payslip is a {s.state === "DRAFT" ? "draft" : "approved run that has not been paid"}. It can still change.</p> : null}
        <div className="mt-5 grid gap-8 sm:grid-cols-2">
          <table className="w-full text-left text-[15px]"><thead><tr><th className={th} colSpan={2}>Earnings</th></tr></thead><tbody className="divide-y divide-line">
            {row("Basic salary", fmtMoney(s.basic), "b")}
            {s.earnings.map((l, i) => row(l.name, fmtMoney(l.amount), `e${i}`))}
            {s.notEmployedCut ? row("Days before joining or after leaving", `−${fmtMoney(s.notEmployedCut)}`, "ne") : null}
            {s.adjustments.filter((x) => x.amount > 0).map((x, i) => row(`${ADJUSTMENT_LABEL[x.kind]}: ${x.label}`, fmtMoney(x.amount), `a${i}`))}
          </tbody></table>
          <table className="w-full text-left text-[15px]"><thead><tr><th className={th} colSpan={2}>Deductions</th></tr></thead><tbody className="divide-y divide-line">
            {s.deductions.map((l, i) => row(l.name, fmtMoney(l.amount), `d${i}`))}
            {s.unpaidCut ? row(`Absent or unpaid leave, ${unpaid} day${unpaid === 1 ? "" : "s"}`, fmtMoney(s.unpaidCut), "u") : null}
            {s.advanceRepayment ? row("Salary advance instalment", fmtMoney(s.advanceRepayment), "adv") : null}
            {s.adjustments.filter((x) => x.amount < 0).map((x, i) => row(x.label, fmtMoney(-x.amount), `x${i}`))}
            {!s.deductions.length && !s.unpaidCut && !s.advanceRepayment && !s.adjustments.some((x) => x.amount < 0) ? <tr><td className="py-1.5 text-muted" colSpan={2}>None</td></tr> : null}
          </tbody></table>
        </div>
        <div className="mt-6 flex flex-wrap items-baseline justify-between gap-3 border-t border-line pt-4">
          <p className="text-[14px] text-muted">Total deductions {fmtMoney(s.totalDeductions)}</p>
          <p className="text-[15px] text-muted">Net pay <span className="ml-2 text-[28px] font-semibold tabular-nums text-ink" data-testid="payslip-net">{fmtMoney(s.net)}</span></p>
        </div>
        <dl className="mt-6 grid gap-x-8 gap-y-1 border-t border-line pt-4 text-[14px] sm:grid-cols-2">
          <div className="flex justify-between gap-3"><dt className="text-muted">Working days in the month</dt><dd className="tabular-nums">{a.workingDays}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-muted">Days employed</dt><dd className="tabular-nums">{a.employedDays}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-muted">Present</dt><dd className="tabular-nums">{a.presentDays}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-muted">Paid leave</dt><dd className="tabular-nums">{a.paidLeaveDays}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-muted">Unpaid leave</dt><dd className="tabular-nums">{a.unpaidLeaveDays}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-muted">Absent</dt><dd className="tabular-nums">{a.absentDays}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-muted">Gross pay</dt><dd className="tabular-nums">{fmtMoney(s.gross)}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-muted">Paid to</dt><dd>{s.payTo?.label ?? "-"}</dd></div>
        </dl>
        {s.paidAt ? <p className="mt-4 text-[13px] text-muted">Paid {fmtDateTime(s.paidAt)}{s.paymentRef ? `, reference ${s.paymentRef}` : ""}.</p> : null}
      </article>
    </div>
  );
}
