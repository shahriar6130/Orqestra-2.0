import { FolderKanban, Plus } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { CardFrame } from "@/components/layout/frames";
import { ProjectCardView } from "@/components/projects/ProjectCardView";
import { RequestCard } from "@/components/projects/RequestCard";
import { WorkTabs } from "@/components/tasks/WorkTabs";
import { Card } from "@/components/ui/Card";
import { PageHeader } from "@/components/ui/PageHeader";
import { can } from "@/lib/roles";
import { staffEntry } from "@/lib/site-hosts";
import { getSignedInUser } from "@/server/current-user";
import { listAllProjects, listMyProjects } from "@/server/projects";

export const instant = false;

// Any employee can start a project and invite colleagues; they answer a request, and the team works the board.
// The title and a card frame show at once; only what is inside waits for the database.
export default function ProjectsPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Projects" action={<Link href="/projects/new" className="inline-flex h-11 items-center gap-2 rounded-control bg-action px-4 text-[15px] font-medium text-on-action hover:bg-action-hover"><Plus size={16} aria-hidden />Start a project</Link>} />
      <Suspense fallback={<CardFrame />}><ProjectsBody /></Suspense>
    </div>
  );
}

async function ProjectsBody() {
  await connection();
  const me = await getSignedInUser();
  if (!me) redirect(staffEntry());
  const oversee = can("projects.oversee", me.role);
  const [mine, all] = await Promise.all([listMyProjects(), oversee ? listAllProjects() : null]);
  const mineIds = new Set([...mine.active, ...mine.closed].map((p) => p.id));
  return (
    <div className="flex flex-col gap-6">
      <WorkTabs current="projects" requests={mine.requests.length} admin={oversee} />
      {mine.requests.length ? (
        <Card>
          <h2 className="text-[17px] font-semibold text-ink">Requests to join <span className="font-normal text-muted tabular-nums">({mine.requests.length})</span></h2>
          <ul className="divide-y divide-line">{mine.requests.map((r) => <RequestCard key={r.id} id={r.id} name={r.name} description={r.description} invitedBy={r.invitedBy} message={r.message} roleTitle={r.roleTitle} dueOn={r.dueOn} />)}</ul>
        </Card>
      ) : null}
      <section aria-label="Your projects" className="flex flex-col gap-3">
        <h2 className="text-[17px] font-semibold text-ink">Your projects <span className="font-normal text-muted tabular-nums">({mine.active.length})</span></h2>
        {mine.active.length ? <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{mine.active.map((p) => <ProjectCardView key={p.id} p={p} />)}</ul> : (
          <Card><div className="flex items-start gap-3"><FolderKanban size={20} aria-hidden className="mt-0.5 text-brand-strong" /><div><p className="text-[15px] text-ink">You are not on a project yet.</p><p className="mt-1 text-[14px] text-muted">Start one and invite colleagues, or wait for a request. Senior people usually start projects; anyone can join one.</p></div></div></Card>
        )}
      </section>
      {mine.closed.length ? (
        <section aria-label="Finished projects" className="flex flex-col gap-3">
          <h2 className="text-[17px] font-semibold text-ink">Finished or cancelled <span className="font-normal text-muted tabular-nums">({mine.closed.length})</span></h2>
          <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{mine.closed.map((p) => <ProjectCardView key={p.id} p={p} />)}</ul>
        </section>
      ) : null}
      {all ? (
        <Card>
          <h2 className="mb-1 text-[17px] font-semibold text-ink">Every project in the company <span className="font-normal text-muted tabular-nums">({all.projects.length})</span></h2>
          <p className="mb-3 text-[14px] text-muted">As Super Admin or HR Admin you can open any project, step in as reviewer, and invite or remove people.</p>
          {all.projects.length ? <div className="overflow-x-auto"><table className="w-full text-left text-[15px]">
            <thead className="text-[13px] text-muted"><tr><th className="pb-2 font-medium">Project</th><th className="pb-2 font-medium">Owner</th><th className="pb-2 font-medium">Status</th><th className="pb-2 text-right font-medium">Team</th><th className="pb-2 text-right font-medium">Progress</th><th className="pb-2 pr-3 text-right font-medium">Overdue</th><th className="pb-2 pl-3 font-medium">Due</th></tr></thead>
            <tbody className="divide-y divide-line">{all.projects.map((p) => (
              <tr key={p.id}><td className="py-2.5 pr-3"><Link href={`/projects/${p.id}`} className="text-brand-strong underline underline-offset-4">{p.name}</Link>{mineIds.has(p.id) ? <span className="ml-2 text-[12px] text-muted">yours</span> : null}</td><td className="py-2.5 pr-3">{p.owner.name}</td><td className="py-2.5 pr-3">{p.stateLabel}</td><td className="py-2.5 text-right tabular-nums">{p.team}</td><td className="py-2.5 text-right tabular-nums">{p.progress.percent}%</td><td className={`py-2.5 pr-3 text-right tabular-nums ${p.progress.overdue ? "font-medium text-danger" : ""}`}>{p.progress.overdue}</td><td className="py-2.5 pl-3 tabular-nums">{p.dueOn ?? "-"}</td></tr>
            ))}</tbody>
          </table></div> : <p className="text-[14px] text-muted">Nobody has started a project yet.</p>}
        </Card>
      ) : null}
    </div>
  );
}
