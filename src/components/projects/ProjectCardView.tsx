import { CalendarClock, Flag, Users } from "lucide-react";
import Link from "next/link";
import { StatusPill } from "@/components/ui/Status";
import type { ProjectCard } from "@/server/projects";

const TONE = { ACTIVE: "success", ON_HOLD: "warning", COMPLETED: "neutral", CANCELLED: "neutral" } as const;

export function Progress({ percent, label }: { percent: number; label?: string }) {
  return <div role="progressbar" aria-label={label ?? "Progress"} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} className="h-2 w-full overflow-hidden rounded-full bg-chip"><div className="h-full bg-brand" style={{ width: `${percent}%` }} /></div>;
}

export function ProjectCardView({ p }: { p: ProjectCard }) {
  return (
    <li className="flex flex-col gap-3 rounded-card border border-line bg-surface p-5" data-testid="project-card">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <Link href={`/projects/${p.id}`} className="min-w-0 break-words text-[17px] font-medium text-brand-strong hover:underline">{p.name}</Link>
        <StatusPill tone={TONE[p.state]}>{p.stateLabel}</StatusPill>
      </div>
      <p className="line-clamp-2 text-[14px] leading-6 text-muted">{p.description}</p>
      <div className="flex flex-col gap-1.5">
        <Progress percent={p.progress.percent} label={`${p.name} progress`} />
        <p className="text-[13px] text-muted tabular-nums">{p.progress.total === 0 ? "No tasks yet" : `${p.progress.done} of ${p.progress.total} tasks done`}{p.progress.inReview ? ` · ${p.progress.inReview} in review` : ""}{p.progress.overdue ? <span className="text-danger"> · {p.progress.overdue} overdue</span> : null}</p>
      </div>
      <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-muted">
        <span className="inline-flex items-center gap-1.5"><Users size={13} aria-hidden />{p.team} on the team</span>
        {p.dueOn ? <span className="inline-flex items-center gap-1.5"><CalendarClock size={13} aria-hidden />Due {p.dueOn}</span> : null}
        {p.priority === "high" ? <span className="inline-flex items-center gap-1.5 text-danger"><Flag size={13} aria-hidden />High priority</span> : null}
        <span>{p.myRole === "LEAD" ? "You lead this" : `Led by ${p.owner.name}`}</span>
      </p>
    </li>
  );
}
