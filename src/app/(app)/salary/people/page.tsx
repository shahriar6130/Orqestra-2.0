import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { CardFrame } from "@/components/layout/frames";
import { DoButton, NoteButton } from "@/components/salary/Do";
import { kindLabel, pct, SalaryTabs, Tile } from "@/components/salary/parts";
import { Card } from "@/components/ui/Card";
import { NoAccess } from "@/components/ui/NoAccess";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusPill } from "@/components/ui/Status";
import { fmtDate } from "@/lib/format";
import { fmtMoney } from "@/lib/salary";
import { staffEntry } from "@/lib/site-hosts";
import { getSignedInUser } from "@/server/current-user";
import { allowed } from "@/server/page-access";
import { listPeopleSalary, listProposals, salaryWaitingCount, type PersonRow } from "@/server/salary";
import { decideRevisionAction } from "../actions";

export const instant = false;

export default function PeoplePage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Salary" description="Everyone's pay in one place. HR proposes a change, the Super Admin approves it." />
      <Suspense fallback={<CardFrame />}><Body /></Suspense>
    </div>
  );
}

const ACCOUNT = { none: <StatusPill tone="danger">No account</StatusPill>, unverified: <StatusPill tone="warning">Not confirmed</StatusPill>, verified: <StatusPill tone="success">Confirmed</StatusPill> } as const;

async function Body() {
  await connection();
  if (!(await allowed("salary.manage"))) return <NoAccess />;
  const me = await getSignedInUser();
  if (!me) redirect(staffEntry());
  const [all, proposals, waiting] = await Promise.all([listPeopleSalary(), listProposals(), salaryWaitingCount(me.id)]);
  const t = all.totals;
  const rows: PersonRow[] = all.rows.filter((r) => r.status !== "EXITED" || r.gross !== null);
  return (
    <>
      <SalaryTabs current="people" admin waiting={waiting} />
      <Card>
        <div className="grid gap-5 sm:grid-cols-3 lg:grid-cols-6">
          <Tile label="People with a salary" value={t.withSalary} />
          <Tile label="Without a salary" value={t.without} tone={t.without ? "danger" : undefined} sub={t.without ? "cannot be paid yet" : undefined} />
          <Tile label="Gross each month" value={fmtMoney(t.monthlyGross)} />
          <Tile label="Take-home each month" value={fmtMoney(t.monthlyNet)} sub="before leave and bonuses" />
          <Tile label="Average gross" value={fmtMoney(t.average)} />
          <Tile label="Waiting" value={t.pendingProposals + t.advancesWaiting} sub={`${t.pendingProposals} change${t.pendingProposals === 1 ? "" : "s"}, ${t.advancesWaiting} advance${t.advancesWaiting === 1 ? "" : "s"}`} />
        </div>
      </Card>

      {proposals.length ? (
        <Card>
          <h2 className="text-[17px] font-semibold text-ink">Salary changes waiting for approval <span className="font-normal text-muted tabular-nums">({proposals.length})</span></h2>
          <ul className="mt-2 divide-y divide-line">
            {proposals.map((p) => (
              <li key={p.id} className="flex flex-col gap-2 py-3" data-testid="proposal">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <Link href={`/salary/people/${p.employeeId}`} className="text-[16px] font-medium text-brand-strong hover:underline">{p.name}</Link>
                  <span className="text-[14px] text-muted">{kindLabel(p.kind)} from {fmtDate(p.effectiveFrom)}, {p.effectiveFrom.slice(0, 4)}</span>
                  <span className="text-[15px] tabular-nums text-ink">{p.previousGross !== null ? `${fmtMoney(p.previousGross)} → ` : ""}{fmtMoney(p.gross)}</span>
                  {p.changePercent !== null ? <span className={`text-[13px] tabular-nums ${p.changePercent >= 0 ? "text-success" : "text-danger"}`}>{pct(p.changePercent)}</span> : null}
                </div>
                <p className="text-[13px] text-muted">Proposed by {p.proposedBy}{p.reason ? `: ${p.reason}` : ""}</p>
                {p.canDecide ? <div className="flex flex-wrap items-start gap-2"><DoButton tone="primary" small label="Approve" action={decideRevisionAction.bind(null, p.id, "approve", "")} /><NoteButton small label="Reject" noteLabel="Why?" required tone="danger" submitLabel="Reject it" action={decideRevisionAction.bind(null, p.id, "reject")} /></div> : <p className="text-[13px] text-muted">{me.role === "SUPER_ADMIN" ? "Another Super Admin has to decide a change to your own pay." : "Waiting for the Super Admin."}</p>}
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[15px]">
            <thead className="text-[13px] text-muted"><tr><th className="pb-2 font-medium">Person</th><th className="pb-2 font-medium">Role</th><th className="pb-2 text-right font-medium">Gross</th><th className="pb-2 text-right font-medium">Take-home</th><th className="pb-2 pl-4 font-medium">Since</th><th className="pb-2 pl-4 font-medium">Payment account</th><th className="pb-2 pl-4 font-medium">Notes</th></tr></thead>
            <tbody className="divide-y divide-line">
              {rows.map((r) => (
                <tr key={r.employeeId} data-testid="salary-person">
                  <td className="py-2.5 pr-3"><Link href={`/salary/people/${r.employeeId}`} className="font-medium text-brand-strong hover:underline">{r.name}</Link><span className="block text-[13px] text-muted">{r.title}{r.department ? `, ${r.department}` : ""}</span></td>
                  <td className="py-2.5 pr-3 text-[14px] text-muted">{r.role === "SUPER_ADMIN" ? "Super Admin" : r.role === "ADMIN" ? "HR Admin" : "Employee"}{r.status === "ON_NOTICE" ? ", on notice" : r.status === "EXITED" ? ", left" : ""}</td>
                  <td className="py-2.5 text-right tabular-nums">{r.gross !== null ? fmtMoney(r.gross) : <span className="text-danger">Not set</span>}</td>
                  <td className="py-2.5 text-right tabular-nums">{r.net !== null ? fmtMoney(r.net) : ""}</td>
                  <td className="py-2.5 pl-4 text-[14px] text-muted">{r.effectiveFrom ? `${fmtDate(r.effectiveFrom)}, ${r.effectiveFrom.slice(0, 4)}` : ""}{r.lastChangePercent !== null && r.lastChange ? <span className={`ml-2 tabular-nums ${r.lastChangePercent >= 0 ? "text-success" : "text-danger"}`}>{pct(r.lastChangePercent)}</span> : null}</td>
                  <td className="py-2.5 pl-4">{ACCOUNT[r.account]}</td>
                  <td className="py-2.5 pl-4 text-[13px] text-muted">{[r.pending ? `${r.pending} change waiting` : "", r.openAdvance ? "advance open" : ""].filter(Boolean).join(", ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
