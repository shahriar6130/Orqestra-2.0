import { Suspense } from "react";
import { CardFrame } from "@/components/layout/frames";
import { AlertTriangle, CalendarClock, CheckCheck, ClipboardCheck, Plus, Timer } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { TaskRow } from "@/components/tasks/TaskRow";
import { WorkTabs } from "@/components/tasks/WorkTabs";
import { Card } from "@/components/ui/Card";
import { PageHeader } from "@/components/ui/PageHeader";
import { can } from "@/lib/roles";
import { STATE_LABEL } from "@/lib/work-tasks";
import { getSignedInUser } from "@/server/current-user";
import { listAllTasks } from "@/server/work-tasks";
import { staffEntry } from "@/lib/site-hosts";

export const instant = false;

// Issue #55: Super Admin and HR Admin see every task, how people are doing, and can step in as reviewer.
// The title and a card frame are on screen at once; only what is inside waits for the database.
export default function TaskMonitorPage({ searchParams }: { searchParams: Promise<{ state?: string; person?: string }> }) {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Tasks" action={<Link href="/tasks/new" className="inline-flex h-11 items-center gap-2 rounded-control bg-action px-4 text-[15px] font-medium text-on-action hover:bg-action-hover"><Plus size={16} aria-hidden />Assign a task</Link>} />
      <Suspense fallback={<CardFrame />}><TaskMonitorPageBody searchParams={searchParams} /></Suspense>
    </div>
  );
}

async function TaskMonitorPageBody({ searchParams }: { searchParams: Promise<{ state?: string; person?: string }> }) {
  await connection();
  const me = await getSignedInUser();
  if (!me) redirect(staffEntry());
  if (!can("tasks.monitor", me.role)) redirect("/portal/tasks");
  const sp = await searchParams;
  const { tasks, stats, people } = await listAllTasks({ state: sp.state, person: sp.person });
  const tile = (icon: React.ReactNode, label: string, value: string | number, hint?: string) => (
    <div className="rounded-card border border-line bg-surface p-4"><div className="flex items-center gap-2 text-[13px] text-muted"><span className="text-brand-strong" aria-hidden>{icon}</span>{label}</div><p className="mt-2 text-[28px] font-semibold leading-8 tabular-nums text-ink">{value}</p>{hint ? <p className="mt-1 text-[13px] text-muted">{hint}</p> : null}</div>
  );
  const sel = "h-10 rounded-control border border-line bg-surface px-3 text-[14px] text-ink";
  return (
    <div className="flex flex-col gap-6">
      <WorkTabs current="tasks" admin />
      <div className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-3">
        {tile(<Timer size={16} />, "In progress", stats.active)}
        {tile(<ClipboardCheck size={16} />, "Waiting for review", stats.awaitingReview, `${stats.toAnswer} waiting for an answer`)}
        {tile(<AlertTriangle size={16} />, "Overdue", stats.overdue)}
        {tile(<CalendarClock size={16} />, "Due this week", stats.dueThisWeek)}
        {tile(<CheckCheck size={16} />, "Done this month", stats.doneThisMonth, stats.onTimeRate === null ? undefined : `${stats.onTimeRate}% on time`)}
      </div>
      {stats.byPerson.length ? (
        <Card>
          <h2 className="mb-3 text-[17px] font-semibold text-ink">By person</h2>
          <div className="overflow-x-auto"><table className="w-full text-left text-[15px]">
            <thead className="text-[13px] text-muted"><tr><th className="pb-2 font-medium">Person</th><th className="pb-2 text-right font-medium">Open</th><th className="pb-2 text-right font-medium">Overdue</th><th className="pb-2 text-right font-medium">Done</th></tr></thead>
            <tbody className="divide-y divide-line">{stats.byPerson.map((p) => (
              <tr key={p.id}><td className="py-2.5"><Link href={`/tasks?person=${p.id}`} className="text-brand-strong underline underline-offset-4">{p.name}</Link></td><td className="py-2.5 text-right tabular-nums">{p.open}</td><td className={`py-2.5 text-right tabular-nums ${p.overdue ? "font-medium text-danger" : ""}`}>{p.overdue}</td><td className="py-2.5 text-right tabular-nums">{p.done}</td></tr>
            ))}</tbody>
          </table></div>
        </Card>
      ) : null}
      <Card>
        <form className="mb-4 flex flex-wrap items-center gap-2">
          <select name="state" defaultValue={sp.state ?? ""} aria-label="Status" className={sel}><option value="">All statuses</option><option value="OVERDUE">Overdue</option>{Object.entries(STATE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          <select name="person" defaultValue={sp.person ?? ""} aria-label="Person" className={sel}><option value="">Everyone</option>{people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
          <button type="submit" className="h-10 rounded-control border border-line px-3 text-[14px] text-ink hover:bg-tint">Filter</button>
          {sp.state || sp.person ? <Link href="/tasks" className="text-[14px] text-brand-strong underline underline-offset-4">Clear</Link> : null}
        </form>
        {tasks.length ? <ul className="divide-y divide-line">{tasks.map((t) => <TaskRow key={t.id} task={t} viewerId={me.id} showAssignee />)}</ul> : <p className="py-3 text-muted">No tasks match.</p>}
      </Card>
    </div>
  );
}
