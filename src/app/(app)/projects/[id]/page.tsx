import { ArrowLeft, CalendarClock, Crown, Flag } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Board } from "@/components/projects/Board";
import { CommentBox } from "@/components/projects/CommentBox";
import { InvitePanel } from "@/components/projects/InvitePanel";
import { MemberActions } from "@/components/projects/MemberActions";
import { ProjectControls } from "@/components/projects/ProjectControls";
import { ProjectTaskForm } from "@/components/projects/ProjectTaskForm";
import { Progress } from "@/components/projects/ProjectCardView";
import { RequestCard } from "@/components/projects/RequestCard";
import { Card } from "@/components/ui/Card";
import { NoAccess } from "@/components/ui/NoAccess";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusPill } from "@/components/ui/Status";
import { fmtDateTime } from "@/lib/format";
import { Forbidden } from "@/server/guard";
import { getProject, listInvitable, ProjectError } from "@/server/projects";

export const instant = false;
const TONE = { ACTIVE: "success", ON_HOLD: "warning", COMPLETED: "neutral", CANCELLED: "neutral" } as const;
const TABS = [["board", "Board"], ["team", "Team"], ["discussion", "Discussion"], ["about", "About"]] as const;

export default async function ProjectPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  await connection();
  const { id } = await params;
  const sp = await searchParams;
  const tab = TABS.find(([t]) => t === sp.tab)?.[0] ?? "board";
  let v;
  try { v = await getProject(id); }
  catch (error) {
    if (error instanceof Forbidden) return <NoAccess />;
    if (error instanceof ProjectError) notFound();
    throw error;
  }
  const { project: p, members, viewer, progress } = v;
  const team = members.filter((m) => m.state === "ACTIVE");
  const people = viewer.canInvite && tab === "team" ? await listInvitable(id) : [];
  const href = (t: string) => `/projects/${id}${t === "board" ? "" : `?tab=${t}`}`;
  return (
    <div className="flex flex-col gap-6">
      <Link href="/projects" className="inline-flex min-h-9 w-fit items-center gap-2 text-sm text-brand-strong hover:underline"><ArrowLeft size={14} aria-hidden />Projects</Link>
      <PageHeader title={p.name} description={<span className="flex flex-wrap items-center gap-x-4 gap-y-1"><StatusPill tone={TONE[p.state]}>{p.stateLabel}</StatusPill><span>Led by {p.owner.name}</span>{p.dueOn ? <span className="inline-flex items-center gap-1.5"><CalendarClock size={14} aria-hidden />Due {p.dueOn}</span> : null}{p.priority === "high" ? <span className="inline-flex items-center gap-1.5 text-danger"><Flag size={14} aria-hidden />High priority</span> : null}</span>} />
      {viewer.invite ? <Card><h2 className="text-[17px] font-semibold text-ink">You were asked to join this project</h2><ul><RequestCard id={p.id} name={p.name} description={p.description} invitedBy={viewer.invite.invitedBy} message={viewer.invite.message} roleTitle={viewer.invite.roleTitle} dueOn={p.dueOn} /></ul></Card> : null}
      {p.state === "ON_HOLD" ? <p role="status" className="rounded-card border border-warning bg-surface px-4 py-3 text-[14px] text-ink">This project is on hold. Nobody can start or submit work until a lead resumes it.</p> : null}
      <Card>
        <div className="grid gap-4 sm:grid-cols-4">
          <div className="sm:col-span-2"><p className="mb-2 text-[13px] text-muted">Progress</p><Progress percent={progress.percent} label="Project progress" /><p className="mt-2 text-[14px] text-ink tabular-nums">{progress.percent}% · {progress.done} of {progress.total} tasks done</p></div>
          <div><p className="text-[13px] text-muted">Open</p><p className="text-[22px] font-semibold text-ink tabular-nums">{progress.open}</p><p className="text-[13px] text-muted">{progress.inReview} in review</p></div>
          <div><p className="text-[13px] text-muted">Overdue</p><p className={`text-[22px] font-semibold tabular-nums ${progress.overdue ? "text-danger" : "text-ink"}`}>{progress.overdue}</p><p className="text-[13px] text-muted">{team.length} on the team</p></div>
        </div>
        {viewer.canClose ? <div className="mt-5 border-t border-line pt-4"><ProjectControls id={p.id} state={p.state} /></div> : null}
      </Card>
      <nav aria-label="Project sections" className="flex gap-1 border-b border-line">{TABS.map(([t, label]) => <Link key={t} href={href(t)} aria-current={tab === t ? "page" : undefined} className={`inline-flex h-10 items-center border-b-2 px-4 text-[15px] ${tab === t ? "border-brand font-medium text-ink" : "border-transparent text-muted hover:text-ink"}`}>{label}</Link>)}</nav>

      {tab === "board" ? (
        <div className="flex flex-col gap-4">
          {viewer.canAssign ? <ProjectTaskForm projectId={p.id} team={team.map((m) => ({ id: m.userId, name: m.name }))} viewerId={viewer.id} canAssign={viewer.isLead || viewer.isAdmin} /> : null}
          <Board tasks={v.tasks} viewerId={viewer.id} />
        </div>
      ) : null}

      {tab === "team" ? (
        <div className="flex flex-col gap-4">
          {viewer.canInvite ? <InvitePanel projectId={p.id} people={people} /> : null}
          <Card>
            <div className="overflow-x-auto"><table className="w-full text-left text-[15px]">
              <thead className="text-[13px] text-muted"><tr><th className="pb-2 font-medium">Person</th><th className="pb-2 font-medium">Part</th><th className="pb-2 font-medium">Status</th><th className="pb-2 text-right font-medium">Open</th><th className="pb-2 text-right font-medium">Done</th><th className="pb-2" /></tr></thead>
              <tbody className="divide-y divide-line">{members.map((m) => (
                <tr key={m.id}>
                  <td className="py-2.5 pr-3"><span className="flex items-center gap-2 text-ink">{m.name}{m.role === "LEAD" ? <span className="inline-flex items-center gap-1 text-[12px] text-brand-strong"><Crown size={12} aria-hidden />Lead</span> : null}</span><span className="text-[13px] text-muted">{m.designation ?? "Employee"}</span></td>
                  <td className="py-2.5 pr-3 text-[14px]">{m.roleTitle ?? (m.role === "LEAD" ? "Project lead" : "-")}</td>
                  <td className="py-2.5 pr-3 text-[14px]">{m.stateLabel}{m.state === "DECLINED" && m.declineReason && (viewer.isLead || viewer.isAdmin) ? <span className="block max-w-[260px] text-[12px] text-muted">&ldquo;{m.declineReason}&rdquo;</span> : null}</td>
                  <td className="py-2.5 text-right tabular-nums">{m.state === "ACTIVE" ? m.openTasks : "-"}</td>
                  <td className="py-2.5 text-right tabular-nums">{m.state === "ACTIVE" ? m.doneTasks : "-"}</td>
                  <td className="py-2.5 pl-3 text-right">{m.state === "ACTIVE" && m.userId !== p.owner.id && (p.state === "ACTIVE" || p.state === "ON_HOLD") ? (m.userId === viewer.id ? <MemberActions projectId={p.id} userId={m.userId} label="Leave project" /> : viewer.isLead || viewer.isAdmin ? <MemberActions projectId={p.id} userId={m.userId} label="Remove" /> : null) : null}</td>
                </tr>))}</tbody>
            </table></div>
          </Card>
        </div>
      ) : null}

      {tab === "discussion" ? <Card><CommentBox target={{ projectId: p.id }} comments={v.comments} /></Card> : null}

      {tab === "about" ? (
        <Card>
          <h2 className="mb-1 text-[13px] font-medium text-muted">What it is about</h2>
          <p className="whitespace-pre-wrap break-words text-[15px] leading-6 text-ink">{p.description}</p>
          {p.goal ? <><h2 className="mb-1 mt-5 text-[13px] font-medium text-muted">Goal</h2><p className="whitespace-pre-wrap break-words text-[15px] leading-6 text-ink">{p.goal}</p></> : null}
          <dl className="mt-5 grid gap-3 text-[14px] sm:grid-cols-3">
            <div><dt className="text-[13px] text-muted">Started</dt><dd className="text-ink">{p.startOn ?? fmtDateTime(p.createdAt)}</dd></div>
            <div><dt className="text-[13px] text-muted">Due</dt><dd className="text-ink">{p.dueOn ?? "No date set"}</dd></div>
            <div><dt className="text-[13px] text-muted">{p.completedAt ? "Completed" : "Created"}</dt><dd className="text-ink">{fmtDateTime(p.completedAt ?? p.createdAt)}</dd></div>
          </dl>
        </Card>
      ) : null}
    </div>
  );
}
