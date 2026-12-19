import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { TaskActionsPanel } from "@/components/tasks/TaskActionsPanel";
import { Card } from "@/components/ui/Card";
import { NoAccess } from "@/components/ui/NoAccess";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusPill } from "@/components/ui/Status";
import { fmtDateTime } from "@/lib/format";
import { can } from "@/lib/roles";
import { getSignedInUser } from "@/server/current-user";
import { Forbidden } from "@/server/guard";
import { getTask, TaskError } from "@/server/work-tasks";

export const instant = false;
const TONE = { PENDING_ACCEPT: "warning", ACTIVE: "neutral", DECLINED: "danger", SUBMITTED: "warning", DONE: "success", CANCELLED: "neutral" } as const;

export default async function TaskPage({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  let data;
  try { data = await getTask(id); }
  catch (error) {
    if (error instanceof Forbidden) return <NoAccess />;
    if (error instanceof TaskError) notFound();
    throw error;
  }
  const { task, actions } = data;
  const me = await getSignedInUser();
  const back = me && can("tasks.monitor", me.role) ? "/tasks" : "/portal/tasks";
  const events: { at: string; text: string }[] = [
    { at: task.createdAt, text: `${task.assigner.name} ${task.assigner.id === task.assignee.id ? "added this to their own list" : task.forced ? `assigned this directly to ${task.assignee.name}` : `asked ${task.assignee.name} to do this`}` },
    ...(task.declineReason ? [{ at: task.createdAt, text: `${task.assignee.name} declined: ${task.declineReason}` }] : []),
    ...(task.submittedAt ? [{ at: task.submittedAt, text: `${task.assignee.name} submitted the work` }] : []),
    ...(task.completedAt ? [{ at: task.completedAt, text: "Marked done" }] : []),
  ];
  return (
    <div className="flex max-w-[820px] flex-col gap-6">
      <Link href={back} className="inline-flex min-h-9 items-center gap-2 text-sm text-brand-strong hover:underline"><ArrowLeft size={14} aria-hidden />Tasks</Link>
      <PageHeader title={task.title} description={<span className="flex flex-wrap items-center gap-3"><StatusPill tone={TONE[task.state]}>{task.stateLabel}</StatusPill>{task.priority === "high" ? <span className="text-danger">High priority</span> : null}{task.dueOn ? <span className={task.overdue ? "font-medium text-danger" : ""}>{task.overdue ? "Overdue, was due " : "Due "}{task.dueOn}</span> : null}</span>} />
      <Card>
        <dl className="mb-4 grid gap-3 text-[15px] sm:grid-cols-2">
          <div><dt className="text-[13px] text-muted">From</dt><dd className="text-ink">{task.assigner.name}</dd></div>
          <div><dt className="text-[13px] text-muted">For</dt><dd className="text-ink">{task.assignee.name}</dd></div>
        </dl>
        <h2 className="mb-1 text-[13px] font-medium text-muted">What needs to be done</h2>
        <p className="whitespace-pre-wrap break-words text-[15px] leading-6 text-ink">{task.description}</p>
      </Card>
      {task.submissionNote ? <Card><h2 className="mb-1 text-[13px] font-medium text-muted">Submitted work</h2><p className="whitespace-pre-wrap break-words text-[15px] leading-6 text-ink">{task.submissionNote}</p></Card> : null}
      {task.reviewNote ? <Card><h2 className="mb-1 text-[13px] font-medium text-muted">Review note</h2><p className="whitespace-pre-wrap break-words text-[15px] leading-6 text-ink">{task.reviewNote}</p></Card> : null}
      <TaskActionsPanel id={task.id} actions={actions} />
      <Card>
        <h2 className="mb-3 text-[15px] font-semibold text-ink">History</h2>
        <ol className="space-y-2 text-[14px]">{events.map((e, i) => <li key={i} className="flex flex-wrap justify-between gap-2"><span className="text-ink">{e.text}</span><time dateTime={e.at} className="text-muted">{fmtDateTime(e.at)}</time></li>)}</ol>
      </Card>
    </div>
  );
}
