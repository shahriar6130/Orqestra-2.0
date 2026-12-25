import { listManagedDepartments } from "@/server/hr/departments";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Users } from "lucide-react";
import { KanbanBoard, KanbanSort } from "@/components/hiring/KanbanBoard";
import { ApplicationForm } from "@/components/hiring/ApplicationForm";
import { JobForm } from "@/components/hiring/JobForm";
import { JobStatusPill } from "@/components/hiring/StageChip";
import { JobWebsiteToggle } from "@/components/hiring/JobWebsiteToggle";
import { Card } from "@/components/ui/Card";
import { PageHeader } from "@/components/ui/PageHeader";
import { getSignedInUser } from "@/server/current-user";
import { orRedirect } from "@/server/hiring/access";
import { readNotice } from "@/server/hiring/consent";
import { getJob } from "@/server/hiring/jobs";
import { getBoard, sortKeyOf } from "@/server/hiring/pipeline";
import { getRanking } from "@/server/hiring/ranking";
import { RankingPanel } from "@/components/hiring/RankingPanel";

export const instant = false;

async function loadNotice(lang: "en" | "bn") {
  try {
    const n = await readNotice(lang);
    return n.version ? { version: n.version, body: n.body } : null;
  } catch {
    return null;
  }
}

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ sort?: string }> }) {
  await connection();
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const sort = sortKeyOf(sp.sort);
  const job = await orRedirect(() => getJob(id));
  if (!job) notFound();
  const role = (await getSignedInUser())?.role;
  const canEdit = role === "ADMIN" || role === "SUPER_ADMIN";
  const [en, bn, columns, ranking] = await Promise.all([loadNotice("en"), loadNotice("bn"), orRedirect(() => getBoard(job.id, sort)), getRanking(job.id).catch(() => [])]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <PageHeader title={job.title} />
        <div className="flex flex-wrap items-center gap-4">
          <JobStatusPill status={job.status} />
          {canEdit ? <JobWebsiteToggle jobId={job.id} on={job.status === "OPEN"} closed={job.status === "CLOSED"} title={job.title} /> : null}
        </div>
      </div>

      <RankingPanel rows={ranking} />

      <Card>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-[18px] font-semibold text-ink">Pipeline ({job.applications.length})</h2>
          {job.applications.length > 0 ? <KanbanSort jobId={job.id} sort={sort} /> : null}
        </div>
        {job.applications.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-10 text-center">
            <Users size={28} className="text-muted" aria-hidden />
            <p className="text-ink">No applications yet.</p>
          </div>
        ) : (
          <KanbanBoard jobId={job.id} columns={columns} canMove={canEdit} />
        )}
      </Card>

      <Card>
        <h2 className="mb-4 text-[18px] font-semibold text-ink">Job details</h2>
        {canEdit ? (
          <JobForm departments={await listManagedDepartments()}
            initial={{
              id: job.id, title: job.title, department: job.department ?? "", workMode: job.workMode,
              description: job.description, criteria: job.criteria, status: job.status, aiInterview: job.aiInterview, aiInterviewQuestions: job.aiInterviewQuestions, aiInterviewInstructions: job.aiInterviewInstructions, aiInterviewLanguage: job.aiInterviewLanguage, aiInterviewStyle: job.aiInterviewStyle,
            }}
          />
        ) : (
          <ul className="list-disc space-y-1 pl-5 text-ink">
            {job.criteria.map((c) => (
              <li key={c.id}>{c.label}{c.must ? " (must have)" : ""}</li>
            ))}
          </ul>
        )}
      </Card>

      {canEdit && job.status !== "CLOSED" ? (
        <Card>
          <h2 className="mb-4 text-[18px] font-semibold text-ink">Add an application</h2>
          <ApplicationForm jobId={job.id} notice={{ en, bn }} />
        </Card>
      ) : null}
    </div>
  );
}
