import { Flag } from "lucide-react";
import Link from "next/link";
import { StatusPill } from "@/components/ui/Status";
import type { TaskView } from "@/server/work-tasks";

const TONE = { PENDING_ACCEPT: "warning", ACTIVE: "neutral", DECLINED: "danger", SUBMITTED: "warning", DONE: "success", CANCELLED: "neutral" } as const;

export function TaskRow({ task, viewerId, showAssignee = false }: { task: TaskView; viewerId: string; showAssignee?: boolean }) {
  const mine = task.assignee.id === viewerId;
  return (
    <li className="py-3.5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Link href={`/tasks/${task.id}`} className="break-words text-[16px] font-medium text-brand-strong hover:underline">{task.title}</Link>
          <p className="mt-0.5 text-[13px] text-muted">
            {showAssignee || !mine ? `For ${task.assignee.name}` : `From ${task.assigner.id === viewerId ? "yourself" : task.assigner.name}`}
            {task.forced && !task.project ? " · assigned directly" : ""}
            {task.project ? <> · <Link href={`/projects/${task.project.id}`} className="text-brand-strong hover:underline">{task.project.name}</Link></> : null}
            {task.priority === "high" ? <span className="ml-2 inline-flex items-center gap-1 text-danger"><Flag size={12} aria-hidden />High priority</span> : null}
          </p>
        </div>
        <div className="flex items-center gap-3">
          {task.dueOn ? <span className={`text-[13px] tabular-nums ${task.overdue ? "font-medium text-danger" : "text-muted"}`}>{task.overdue ? "Overdue · " : "Due "}{task.dueOn}</span> : null}
          <StatusPill tone={TONE[task.state]}>{task.project && task.state === "ACTIVE" ? (task.started ? "In progress" : "To do") : task.state === "SUBMITTED" && task.project ? "In review" : task.stateLabel}</StatusPill>
        </div>
      </div>
    </li>
  );
}
