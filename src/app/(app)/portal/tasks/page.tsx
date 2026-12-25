import { Plus } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { TaskRow } from "@/components/tasks/TaskRow";
import { WorkTabs } from "@/components/tasks/WorkTabs";
import { projectRequestsCount } from "@/server/projects";
import { Card } from "@/components/ui/Card";
import { PageHeader } from "@/components/ui/PageHeader";
import { db } from "@/server/db";
import { requireRole } from "@/server/guard";
import { keepAdminsOutOfPortal } from "@/server/portal-access";
import { getLocale, getT } from "@/server/i18n";
import { fmtDate } from "@/lib/format";
import { listMyTasks, type TaskView } from "@/server/work-tasks";

export const instant = false;

function Section({ title, tasks, viewerId, empty, showAssignee }: { title: string; tasks: TaskView[]; viewerId: string; empty?: string; showAssignee?: boolean }) {
  if (!tasks.length && !empty) return null;
  return (
    <Card>
      <h2 className="mb-1 text-[17px] font-semibold text-ink">{title} <span className="font-normal text-muted tabular-nums">({tasks.length})</span></h2>
      {tasks.length ? <ul className="divide-y divide-line">{tasks.map((t) => <TaskRow key={t.id} task={t} viewerId={viewerId} showAssignee={showAssignee} />)}</ul> : <p className="py-2 text-[14px] text-muted">{empty}</p>}
    </Card>
  );
}

export default async function MyTasksPage() {
  await connection();
  const user = await requireRole();
  keepAdminsOutOfPortal(user.role);
  const [employee, t, locale, mine, requests] = await Promise.all([
    db.employee.findUnique({ where: { userId: user.id }, select: { id: true } }), getT(), getLocale(), listMyTasks(), projectRequestsCount(user.id),
  ]);
  const handover = employee ? await db.exitTask.findMany({
    where: { state: "OPEN", case: { state: "OPEN" }, OR: [{ ownerId: employee.id }, { successorId: employee.id }] },
    select: { id: true, caseId: true, title: true, dueOn: true },
    orderBy: [{ dueOn: "asc" }, { id: "asc" }], take: 100,
  }) : [];
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("nav.tasks")} action={<Link href="/tasks/new" className="inline-flex h-11 items-center gap-2 rounded-control bg-action px-4 text-[15px] font-medium text-on-action hover:bg-action-hover"><Plus size={16} aria-hidden />Assign a task</Link>} />
      <WorkTabs current="tasks" requests={requests} />
      <Section title="Waiting for your answer" tasks={mine.toAnswer} viewerId={user.id} />
      <Section title="Waiting for your review" tasks={mine.sentToReview} viewerId={user.id} showAssignee />
      <Section title="To do and in progress" tasks={mine.active} viewerId={user.id} empty="Nothing open. Accepted tasks, project tasks and your own to-dos appear here." />
      <Section title="Submitted by you" tasks={mine.inReview} viewerId={user.id} />
      <Section title="Tasks you assigned" tasks={mine.sentWaiting} viewerId={user.id} showAssignee />
      <Section title="Recently done" tasks={mine.recentDone} viewerId={user.id} />
      {handover.length ? <Card>
        <h2 className="mb-1 text-[17px] font-semibold text-ink">Handover tasks <span className="font-normal text-muted tabular-nums">({handover.length})</span></h2>
        <ul className="divide-y divide-line">{handover.map((task) => <li key={task.id} className="flex items-baseline justify-between gap-3 py-3">
          <Link href={`/exit/${task.caseId}#task-${task.id}`} className="font-medium text-brand-strong hover:underline">{task.title}</Link>
          {task.dueOn ? <span className="text-sm text-muted">{fmtDate(task.dueOn.toISOString().slice(0, 10), undefined, locale)}</span> : null}
        </li>)}</ul>
      </Card> : null}
      <div className="flex flex-wrap gap-5 text-sm">
        <Link href="/exit" className="text-brand-strong underline underline-offset-4">{t("portal.handover_history")}</Link>
        <Link href="/portal/interviews" className="text-brand-strong underline underline-offset-4">My interviews</Link>
      </div>
    </div>
  );
}
