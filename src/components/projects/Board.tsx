import { Flag } from "lucide-react";
import Link from "next/link";
import { StartButton } from "@/components/projects/StartButton";
import { COLUMNS } from "@/lib/projects";
import type { ProjectView } from "@/server/projects";

/** To do, in progress, in review, done: each card opens the task, where the work is submitted, reviewed and approved. */
export function Board({ tasks, viewerId }: { tasks: ProjectView["tasks"]; viewerId: string }) {
  const closed = tasks.filter((t) => t.column === "CLOSED");
  const waiting = tasks.filter((t) => t.column === "WAITING");
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {COLUMNS.map((col) => {
          const items = tasks.filter((t) => t.column === col.id);
          return (
            <section key={col.id} aria-label={col.label} className="flex min-h-[140px] flex-col gap-3 rounded-card border border-line bg-tint p-3">
              <h3 className="flex items-center justify-between px-1 text-[14px] font-semibold text-ink">{col.label}<span className="rounded-full bg-surface px-2 text-[12px] font-medium text-muted tabular-nums">{items.length}</span></h3>
              <ul className="flex flex-col gap-2.5">
                {items.map((t) => (
                  <li key={t.id} className="flex flex-col gap-2 rounded-card border border-line bg-surface p-3" data-testid="board-task">
                    <Link href={`/tasks/${t.id}`} className="break-words text-[15px] font-medium leading-5 text-brand-strong hover:underline">{t.title}</Link>
                    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-muted">
                      <span>{t.assignee.id === viewerId ? "You" : t.assignee.name}</span>
                      {t.dueOn ? <span className={`tabular-nums ${t.overdue ? "font-medium text-danger" : ""}`}>{t.overdue ? "Overdue " : "Due "}{t.dueOn}</span> : null}
                      {t.priority === "high" ? <span className="inline-flex items-center gap-1 text-danger"><Flag size={11} aria-hidden />High</span> : null}
                      {t.estimateHours ? <span className="tabular-nums">{t.estimateHours} h</span> : null}
                    </p>
                    {col.id === "REVIEW" && t.reviewer ? <p className="text-[12px] text-muted">{t.reviewer.id === viewerId ? "Waiting for you to review" : `Reviewer: ${t.reviewer.name}`}</p> : null}
                    {t.actions.start ? <StartButton id={t.id} /> : null}
                    {col.id === "REVIEW" && (t.actions.approve || t.actions.changes) ? <Link href={`/tasks/${t.id}`} className="inline-flex h-8 w-fit items-center rounded-control bg-action px-3 text-[13px] font-medium text-on-action hover:bg-action-hover">Review</Link> : null}
                  </li>
                ))}
                {items.length === 0 ? <li className="px-1 py-2 text-[13px] text-muted">Nothing here.</li> : null}
              </ul>
            </section>
          );
        })}
      </div>
      {waiting.length ? <p className="text-[14px] text-muted">{waiting.length} task{waiting.length === 1 ? " is" : "s are"} waiting for someone to accept.</p> : null}
      {closed.length ? (
        <details className="rounded-card border border-line bg-surface">
          <summary className="cursor-pointer px-4 py-3 text-[15px] font-medium text-ink">Cancelled or declined ({closed.length})</summary>
          <ul className="divide-y divide-line border-t border-line">{closed.map((t) => <li key={t.id} className="flex flex-wrap items-baseline justify-between gap-2 px-4 py-2.5 text-[14px]"><Link href={`/tasks/${t.id}`} className="text-brand-strong hover:underline">{t.title}</Link><span className="text-muted">{t.stateLabel} · {t.assignee.name}</span></li>)}</ul>
        </details>
      ) : null}
    </div>
  );
}
