import { Wallet } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { AccountForm } from "@/components/salary/AccountForm";
import { AdvanceForm } from "@/components/salary/AdvanceForm";
import { PackageTable, SalaryTabs, Tile } from "@/components/salary/parts";
import { Advances, AccountSummary, History, Payslips, Section } from "@/components/salary/Sections";
import { CardFrame } from "@/components/layout/frames";
import { Card } from "@/components/ui/Card";
import { PageHeader } from "@/components/ui/PageHeader";
import { fmtDate } from "@/lib/format";
import { can } from "@/lib/roles";
import { fmtMoney } from "@/lib/salary";
import { staffEntry } from "@/lib/site-hosts";
import { getSignedInUser } from "@/server/current-user";
import { getMyAccountForEdit, getMySalary, salaryWaitingCount } from "@/server/salary";

export const instant = false;

// Everyone's own pay, and nobody else's: package, history, payslips, where they are paid, advances.
// The title shows at once; only what is inside waits for the database.
export default function SalaryPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Salary" description="Your pay, payslips and advances. Only you, HR and the Super Admin can see this page." />
      <Suspense fallback={<CardFrame />}><Body /></Suspense>
    </div>
  );
}

async function Body() {
  await connection();
  const me = await getSignedInUser();
  if (!me) redirect(staffEntry());
  const admin = can("salary.manage", me.role);
  const [s, edit, waiting] = await Promise.all([getMySalary(), getMyAccountForEdit(), admin ? salaryWaitingCount(me.id) : Promise.resolve(0)]);
  const tabs = <SalaryTabs current="mine" admin={admin} waiting={waiting} />;
  if (!s) return <>{tabs}<Card><div className="flex items-start gap-3"><Wallet size={20} aria-hidden className="mt-0.5 text-brand-strong" /><p className="text-[15px] text-ink">You do not have an employee record yet, so there is no salary to show. HR can add one.</p></div></Card></>;
  const cur = s.current;
  const openAdvance = s.advances.some((a) => a.state === "REQUESTED" || (a.state === "APPROVED" && a.repaid < a.amount));
  const pv = s.preview;
  return (
    <>
      {tabs}
      <Card>
        {cur ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            <Tile label="Gross a month" value={fmtMoney(cur.gross)} sub={`${s.header.title}${s.header.department ? `, ${s.header.department}` : ""}`} />
            <Tile label="Take-home before leave and bonuses" value={fmtMoney(cur.net)} sub="after the monthly deductions" />
            <Tile label="This salary since" value={fmtDate(cur.effectiveFrom)} sub={cur.effectiveFrom.slice(0, 4)} />
            <Tile label={`Paid so far in ${s.year.year}`} value={fmtMoney(s.year.net)} sub={`${s.year.slips} payslip${s.year.slips === 1 ? "" : "s"}`} />
          </div>
        ) : <p className="text-[15px] text-ink">Your salary has not been set yet. HR will add it, and it appears here once the Super Admin approves it.</p>}
        {s.upcoming ? <p role="status" className="mt-4 border-l-2 border-brand pl-3 text-[14px] text-ink">A new salary of {fmtMoney(s.upcoming.gross)} gross starts on {fmtDate(s.upcoming.effectiveFrom)}, {s.upcoming.effectiveFrom.slice(0, 4)}.</p> : null}
      </Card>

      {pv ? (
        <Section title={`${pv.monthLabel} so far`} hint={`Worked out from your attendance and leave up to ${fmtDate(pv.atDate)}. The real figure is on the payslip after payday.`}>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-5">
            <Tile label="Present" value={`${pv.presentDays} of ${pv.employedDays}`} sub="working days" />
            <Tile label="Paid leave" value={pv.paidLeaveDays} />
            <Tile label="Unpaid leave" value={pv.unpaidLeaveDays} tone={pv.unpaidLeaveDays ? "danger" : undefined} />
            <Tile label="Absent" value={pv.absentDays} tone={pv.absentDays ? "danger" : undefined} sub={pv.absentDays ? "taken off your pay" : undefined} />
            <Tile label="Expected pay this month" value={fmtMoney(pv.net)} sub={pv.unpaidCut ? `${fmtMoney(pv.unpaidCut)} off for days missed, if you attend the rest` : "if you attend the rest of the month"} />
          </div>
        </Section>
      ) : null}

      {cur ? <Section title="Your pay package"><PackageTable basic={cur.basic} earnings={cur.earnings} deductions={cur.deductions} /></Section> : null}
      <Section title="Payslips" hint={s.year.slips ? `${fmtMoney(s.year.gross)} gross and ${fmtMoney(s.year.deductions)} deducted in ${s.year.year}.` : undefined}><Payslips rows={s.payslips} /></Section>
      <Section title="Where you are paid" hint="Only you can read the full number. HR sees the last four digits and confirms the account before payday."><div className="mb-5"><AccountSummary account={s.account} /></div><AccountForm start={edit} /></Section>
      <Section title="Salary advance">
        <Advances items={s.advances} canCancel />
        {cur && !openAdvance ? <div className="mt-5 border-t border-line pt-5"><AdvanceForm basic={cur.basic} /></div> : null}
        {cur && openAdvance ? <p className="mt-4 text-[14px] text-muted">You can ask again once this one is repaid or answered.</p> : null}
      </Section>
      <Section title="How your pay has changed"><History items={s.history} /></Section>
      {admin ? <p className="text-[14px] text-muted">Changing someone&apos;s salary is in <Link href="/salary/people" className="text-brand-strong hover:underline">People</Link>.</p> : null}
    </>
  );
}
