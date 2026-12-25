import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { DoButton, NoteButton } from "@/components/salary/Do";
import { PackageForm } from "@/components/salary/PackageForm";
import { PackageTable, Tile } from "@/components/salary/parts";
import { Advances, AccountSummary, History, Payslips, Section } from "@/components/salary/Sections";
import { Card } from "@/components/ui/Card";
import { NoAccess } from "@/components/ui/NoAccess";
import { PageHeader } from "@/components/ui/PageHeader";
import { fmtDate } from "@/lib/format";
import { fmtMoney } from "@/lib/salary";
import { Forbidden } from "@/server/guard";
import { getPersonSalary } from "@/server/salary";
import { decideRevisionAction, proposeRevisionAction, verifyAccountAction } from "../../actions";

export const instant = false;

// One person's whole pay record, for HR and the Super Admin: package, history with approvals, payslips, account, advances.
export default async function PersonPage({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  let p;
  try { p = await getPersonSalary(id); } catch (e) { if (e instanceof Forbidden) return <NoAccess />; throw e; }
  if (!p) notFound();
  const { header: h, viewer, current: cur } = p;
  const role = h.role === "SUPER_ADMIN" ? "Super Admin" : h.role === "ADMIN" ? "HR Admin" : "Employee";
  return (
    <div className="flex flex-col gap-6">
      <Link href="/salary/people" className="inline-flex min-h-9 w-fit items-center gap-2 text-sm text-brand-strong hover:underline"><ArrowLeft size={14} aria-hidden />People</Link>
      <PageHeader title={h.name} description={`${h.title}${h.department ? `, ${h.department}` : ""} · ${role} · joined ${fmtDate(h.startDate)}, ${h.startDate.slice(0, 4)}${h.manager ? ` · reports to ${h.manager}` : ""}${h.status !== "ACTIVE" ? ` · ${h.status === "ON_NOTICE" ? "on notice" : "left"}` : ""}`} />
      <Card>
        {cur ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            <Tile label="Gross a month" value={fmtMoney(cur.gross)} />
            <Tile label="Take-home before leave and bonuses" value={fmtMoney(cur.net)} />
            <Tile label="This salary since" value={fmtDate(cur.effectiveFrom)} sub={cur.effectiveFrom.slice(0, 4)} />
            <Tile label={`Paid in ${p.year.year}`} value={fmtMoney(p.year.net)} sub={`${p.year.slips} payslip${p.year.slips === 1 ? "" : "s"}`} />
          </div>
        ) : <p className="text-[15px] text-ink">No approved salary yet, so {h.name} cannot be included in payroll.</p>}
        {p.upcoming ? <p role="status" className="mt-4 border-l-2 border-brand pl-3 text-[14px] text-ink">A new salary of {fmtMoney(p.upcoming.gross)} gross starts on {fmtDate(p.upcoming.effectiveFrom)}, {p.upcoming.effectiveFrom.slice(0, 4)}.</p> : null}
      </Card>

      {cur ? <Section title="Current pay package"><PackageTable basic={cur.basic} earnings={cur.earnings} deductions={cur.deductions} /></Section> : null}

      <Section title={cur ? "Change this salary" : "Set a salary"} hint={viewer.canPropose ? (viewer.needsApproval ? "Your change goes to the Super Admin. It applies from the date you choose, once approved." : "It applies from the date you choose.") : undefined}>
        {viewer.canPropose ? <PackageForm key={cur?.id ?? "new"} action={proposeRevisionAction.bind(null, h.employeeId)} start={cur ? { basic: cur.basic, earnings: cur.earnings, deductions: cur.deductions } : null} needsApproval={viewer.needsApproval} today={p.today} /> : <p className="text-[15px] text-muted">{viewer.canProposeWhy}</p>}
      </Section>

      <Section title="Pay history" hint="Every salary this person has had, with who proposed and approved it.">
        <History items={p.history}>
          {(r) => r.state === "PROPOSED" && viewer.canDecide && !viewer.isSelf ? (
            <div className="flex flex-wrap items-start gap-2 pt-1"><DoButton tone="primary" small label="Approve" action={decideRevisionAction.bind(null, r.id, "approve", "")} /><NoteButton small label="Reject" noteLabel="Why?" required tone="danger" submitLabel="Reject it" action={decideRevisionAction.bind(null, r.id, "reject")} /></div>
          ) : null}
        </History>
      </Section>

      <Section title="Payslips" hint="Drafts and approved runs show here for HR. The person sees a payslip only once it is paid."><Payslips rows={p.payslips} showState /></Section>
      <Section title="Payment account" hint="You see the last four digits only. Confirm it once you have checked it with the person.">
        <div className="flex flex-wrap items-center gap-4">
          <AccountSummary account={p.account} />
          {p.account && !p.account.verified && viewer.canVerify ? <DoButton small tone="primary" label="Confirm this account" action={verifyAccountAction.bind(null, h.employeeId)} /> : null}
          {p.account && !p.account.verified && !viewer.canVerify ? <span className="text-[13px] text-muted">Another admin has to confirm your own account.</span> : null}
        </div>
      </Section>
      <Section title="Advances"><Advances items={p.advances} /></Section>
    </div>
  );
}
