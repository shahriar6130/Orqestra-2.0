import { Suspense } from "react";
import Link from "next/link";
import { HiringFrame } from "@/components/layout/frames";
import { Briefcase, Plus } from "lucide-react";
import { connection } from "next/server";
import { Card } from "@/components/ui/Card";
import { ScrollableTable } from "@/components/ui/ScrollableTable";
import { PageHeader } from "@/components/ui/PageHeader";
import { linkButtonCls } from "@/components/hiring/fields";
import { JobStatusPill } from "@/components/hiring/StageChip";
import { JobWebsiteToggle } from "@/components/hiring/JobWebsiteToggle";
import { orRedirect } from "@/server/hiring/access";
import { formatDhaka } from "@/server/hiring/format";
import { listJobs, WORK_MODE_LABEL } from "@/server/hiring/jobs";
import { getT } from "@/server/i18n";

export const instant = false;

// The title, the links and the table frame are on screen at once; only the rows wait for the database.
export default function Page() {
  return (
    <div>
      <PageHeader title="Hiring" />
      <div className="mb-4 flex flex-wrap items-center justify-end gap-4">
        <Link href="/pipeline" className="text-[15px] text-brand-strong underline underline-offset-4">Open the pipeline</Link>
        <Link href="/hiring/jobs/new" className={linkButtonCls}>
          <Plus size={16} aria-hidden /> New job
        </Link>
      </div>
      <Suspense fallback={<HiringFrame />}><Jobs /></Suspense>
    </div>
  );
}

async function Jobs() {
  await connection();
  const t = await getT();
  const jobs = await orRedirect(() => listJobs());
  return (
    <>
      {jobs.length === 0 ? (
        <Card className="flex flex-col items-center gap-2 py-12 text-center">
          <Briefcase size={28} className="text-muted" aria-hidden />
          <p className="text-ink">No jobs yet.</p>
          <Link href="/hiring/jobs/new" className="text-brand-strong underline">Create the first job</Link>
        </Card>
      ) : (
        <Card className="p-0">
          <ScrollableTable label={t("table.jobs")} hint={t("table.scroll_hint")}>
          <table className="w-full text-left text-[15px]">
            <thead>
              <tr className="border-b border-line text-[13px] text-muted">
                <th className="px-6 py-3 font-medium">Job</th>
                <th className="px-3 py-3 font-medium">Status</th>
                <th className="px-3 py-3 font-medium">Website</th>
                <th className="px-3 py-3 font-medium">Work mode</th>
                <th className="px-3 py-3 text-right font-medium">Applications</th>
                <th className="px-6 py-3 text-right font-medium">Created</th>
              </tr>
            </thead>
            <tbody>
              {jobs.map((j) => (
                <tr key={j.id} className="border-b border-line last:border-0 hover:bg-tint">
                  <td className="px-6 py-3">
                    <Link href={`/hiring/jobs/${j.id}`} className="font-medium text-ink hover:underline">{j.title}</Link>
                    {j.department ? <div className="text-[13px] text-muted">{j.department}</div> : null}
                  </td>
                  <td className="px-3 py-3"><JobStatusPill status={j.status} /></td>
                  <td className="px-3 py-3"><JobWebsiteToggle jobId={j.id} on={j.status === "OPEN"} closed={j.status === "CLOSED"} title={j.title} /></td>
                  <td className="px-3 py-3 text-ink">{WORK_MODE_LABEL[j.workMode as keyof typeof WORK_MODE_LABEL] ?? j.workMode}</td>
                  <td className="px-3 py-3 text-right tabular-nums text-ink">{j._count.applications}</td>
                  <td className="px-6 py-3 text-right text-muted">{formatDhaka(j.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          </ScrollableTable>
        </Card>
      )}
    </>
  );
}
