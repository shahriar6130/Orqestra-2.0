import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { CardFrame } from "@/components/layout/frames";
import { NoteButton } from "@/components/salary/Do";
import { SalaryTabs } from "@/components/salary/parts";
import { Advances } from "@/components/salary/Sections";
import { Card } from "@/components/ui/Card";
import { NoAccess } from "@/components/ui/NoAccess";
import { PageHeader } from "@/components/ui/PageHeader";
import { fmtMoney } from "@/lib/salary";
import { staffEntry } from "@/lib/site-hosts";
import { getSignedInUser } from "@/server/current-user";
import { allowed } from "@/server/page-access";
import { listAdvanceQueue, salaryWaitingCount } from "@/server/salary";
import { decideAdvanceAction } from "../actions";

export const instant = false;

export default function AdvancesPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Salary" description="Advances people have asked for. HR answers an employee's request; a Super Admin answers anyone else's." />
      <Suspense fallback={<CardFrame />}><Body /></Suspense>
    </div>
  );
}

async function Body() {
  await connection();
  if (!(await allowed("salary.manage"))) return <NoAccess />;
  const me = await getSignedInUser();
  if (!me) redirect(staffEntry());
  const [rows, waiting] = await Promise.all([listAdvanceQueue(), salaryWaitingCount(me.id)]);
  const open = rows.filter((r) => r.state === "REQUESTED");
  const rest = rows.filter((r) => r.state !== "REQUESTED");
  return (
    <>
      <SalaryTabs current="advances" admin waiting={waiting} />
      <Card>
        <h2 className="mb-1 text-[17px] font-semibold text-ink">Waiting for an answer <span className="font-normal text-muted tabular-nums">({open.length})</span></h2>
        {open.length ? (
          <ul className="divide-y divide-line">
            {open.map((a) => (
              <li key={a.id} className="flex flex-col gap-2 py-3" data-testid="advance-request">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <Link href={`/salary/people/${a.employeeId}`} className="text-[16px] font-medium text-brand-strong hover:underline">{a.name}</Link>
                  <span className="text-[14px] text-muted">{a.title}</span>
                  <span className="text-[16px] font-medium tabular-nums text-ink">{fmtMoney(a.amount)}</span>
                  <span className="text-[13px] text-muted">{a.installments} × {fmtMoney(a.perMonth)}{a.basic ? ` · basic ${fmtMoney(a.basic)}` : ""}</span>
                </div>
                <p className="max-w-[70ch] text-[14px] text-muted">{a.reason}</p>
                {a.canDecide ? (
                  <div className="flex flex-wrap items-start gap-2"><NoteButton small tone="primary" label="Approve" noteLabel="A note for them" submitLabel="Approve" action={decideAdvanceAction.bind(null, a.id, "approve")} /><NoteButton small tone="danger" label="Turn down" noteLabel="Why?" required submitLabel="Turn it down" action={decideAdvanceAction.bind(null, a.id, "reject")} /></div>
                ) : <p className="text-[13px] text-muted">{a.why}</p>}
              </li>
            ))}
          </ul>
        ) : <p className="text-[15px] text-muted">Nothing is waiting.</p>}
      </Card>
      <Card>
        <h2 className="mb-1 text-[17px] font-semibold text-ink">Answered</h2>
        {rest.length ? (
          <ul className="divide-y divide-line">{rest.map((a) => <li key={a.id}><p className="pt-3 text-[15px]"><Link href={`/salary/people/${a.employeeId}`} className="font-medium text-brand-strong hover:underline">{a.name}</Link></p><Advances items={[a]} /></li>)}</ul>
        ) : <p className="text-[15px] text-muted">No advances yet.</p>}
      </Card>
    </>
  );
}
