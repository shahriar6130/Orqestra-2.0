import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { CardFrame } from "@/components/layout/frames";
import { PrepareForm } from "@/components/salary/PrepareForm";
import { RunState, SalaryTabs } from "@/components/salary/parts";
import { Card } from "@/components/ui/Card";
import { NoAccess } from "@/components/ui/NoAccess";
import { PageHeader } from "@/components/ui/PageHeader";
import { fmtDate, todayIn } from "@/lib/format";
import { fmtMoney } from "@/lib/salary";
import { staffEntry } from "@/lib/site-hosts";
import { getSignedInUser } from "@/server/current-user";
import { allowed } from "@/server/page-access";
import { listPayrollRuns, salaryWaitingCount } from "@/server/salary";

export const instant = false;

export default function PayrollPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Salary" description="Each month: HR prepares the run from attendance, leave and salaries, the Super Admin approves it, and it is marked paid on payday." />
      <Suspense fallback={<CardFrame />}><Body /></Suspense>
    </div>
  );
}

async function Body() {
  await connection();
  if (!(await allowed("salary.manage"))) return <NoAccess />;
  const me = await getSignedInUser();
  if (!me) redirect(staffEntry());
  const [{ runs, nextMonth }, waiting] = await Promise.all([listPayrollRuns(), salaryWaitingCount(me.id)]);
  return (
    <>
      <SalaryTabs current="payroll" admin waiting={waiting} />
      <Card>
        <h2 className="mb-3 text-[17px] font-semibold text-ink">Prepare a month</h2>
        <PrepareForm month={nextMonth} max={todayIn().slice(0, 7)} />
        <p className="mt-3 max-w-[70ch] text-[13px] text-muted">Each person is paid the package that applies on the last day of the month. Days they were absent without leave, and unpaid leave, are taken off. People who joined or left mid-month are paid for the days they were employed. A draft can be recalculated until it is approved.</p>
      </Card>
      <Card>
        <h2 className="mb-3 text-[17px] font-semibold text-ink">Payroll runs</h2>
        {runs.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[15px]">
              <thead className="text-[13px] text-muted"><tr><th className="pb-2 font-medium">Month</th><th className="pb-2 font-medium">Status</th><th className="pb-2 text-right font-medium">People</th><th className="pb-2 text-right font-medium">Gross</th><th className="pb-2 text-right font-medium">Net pay</th><th className="pb-2 pl-4 font-medium">Prepared by</th><th className="pb-2 pl-4 font-medium">Approved by</th><th className="pb-2 pl-4 font-medium">Paid</th></tr></thead>
              <tbody className="divide-y divide-line">
                {runs.map((r) => (
                  <tr key={r.id} data-testid="payroll-run">
                    <td className="py-2.5"><Link href={`/salary/payroll/${r.month}`} className="font-medium text-brand-strong hover:underline">{r.monthLabel}</Link></td>
                    <td className="py-2.5"><RunState state={r.state} />{r.flagged ? <span className="ml-2 text-[13px] text-danger">{r.flagged} to check</span> : null}</td>
                    <td className="py-2.5 text-right tabular-nums">{r.slips}</td>
                    <td className="py-2.5 text-right tabular-nums">{fmtMoney(r.gross)}</td>
                    <td className="py-2.5 text-right font-medium tabular-nums text-ink">{fmtMoney(r.net)}</td>
                    <td className="py-2.5 pl-4 text-[14px] text-muted">{r.preparedBy}</td>
                    <td className="py-2.5 pl-4 text-[14px] text-muted">{r.approvedBy ?? ""}</td>
                    <td className="py-2.5 pl-4 text-[14px] text-muted">{r.paidAt ? fmtDate(r.paidAt) : ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="text-[15px] text-muted">No payroll has been run yet. Prepare the first month above.</p>}
      </Card>
    </>
  );
}
