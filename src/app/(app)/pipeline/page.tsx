import { Suspense } from "react";
import { CardFrame } from "@/components/layout/frames";
import { CalendarClock, CircleCheck, Clock3, HandCoins, Hourglass, Users } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { KanbanBoard, KanbanSort } from "@/components/hiring/KanbanBoard";
import { linkButtonCls } from "@/components/hiring/fields";
import { Card } from "@/components/ui/Card";
import { NoAccess } from "@/components/ui/NoAccess";
import { PageHeader } from "@/components/ui/PageHeader";
import { getSignedInUser } from "@/server/current-user";
import { formatDhaka } from "@/server/hiring/format";
import { listJobs } from "@/server/hiring/jobs";
import { orRedirect } from "@/server/hiring/access";
import { BOARD_ROLES, getBoard, getPipelineOverview, sortKeyOf } from "@/server/hiring/pipeline";
import { STAGE_LABEL, STAGES } from "@/server/hiring/stages";

export const instant = false;

function Tile({ icon, label, value, hint }: { icon: ReactNode; label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-card border border-line bg-surface p-4">
      <div className="flex items-center gap-2 text-[13px] text-muted"><span className="text-brand-strong" aria-hidden>{icon}</span>{label}</div>
      <p className="mt-2 text-[28px] font-semibold leading-8 tabular-nums text-ink">{value}</p>
      {hint ? <p className="mt-1 text-[13px] text-muted">{hint}</p> : null}
    </div>
  );
}

// Issues #39 and #48: the pipeline has its own page, for the Super Admin and HR Admin, with the numbers around the board.
// The title and a card frame are on screen at once; only what is inside waits for the database.
export default function PipelinePage({ searchParams }: { searchParams?: Promise<{ sort?: string; job?: string }> }) {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Pipeline" action={<Link href="/hiring/jobs/new" className={linkButtonCls}>New job</Link>} />
      <Suspense fallback={<CardFrame />}><PipelinePageBody searchParams={searchParams} /></Suspense>
    </div>
  );
}

async function PipelinePageBody({ searchParams }: { searchParams?: Promise<{ sort?: string; job?: string }> }) {
  await connection();
  const role = (await getSignedInUser())?.role;
  if (!role || !(BOARD_ROLES as readonly string[]).includes(role)) return <NoAccess />;
  const sp = (await searchParams) ?? {};
  const sort = sortKeyOf(sp.sort);
  const jobs = await orRedirect(() => listJobs());
  const jobFilter = jobs.some((j) => j.id === sp.job) ? sp.job! : null;
  const [overview, columns] = await Promise.all([orRedirect(() => getPipelineOverview(jobFilter)), orRedirect(() => getBoard(jobFilter, sort))]);
  const { kpis: k, counts } = overview;
  const base = jobFilter ? `/pipeline?job=${encodeURIComponent(jobFilter)}` : "/pipeline";
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const max = Math.max(1, ...STAGES.map((s) => counts[s]));

  return (
    <div className="flex flex-col gap-6">
      <form method="get" className="flex flex-wrap items-center gap-2">
        <label htmlFor="pipeline-job" className="text-[13px] text-muted">Job</label>
        <select id="pipeline-job" name="job" defaultValue={jobFilter ?? ""} className="h-10 rounded-control border border-line bg-surface px-3 text-[14px] text-ink">
          <option value="">All jobs</option>
          {jobs.map((j) => <option key={j.id} value={j.id}>{j.title}</option>)}
        </select>
        {sp.sort ? <input type="hidden" name="sort" value={sort} /> : null}
        <button type="submit" className="h-10 rounded-control border border-line px-3 text-[14px] text-ink hover:bg-tint">Show</button>
        <Link href="/hiring" className="ml-auto text-[14px] text-brand-strong underline underline-offset-4">Jobs and postings</Link>
      </form>

      <div className="grid grid-cols-[repeat(auto-fit,minmax(190px,1fr))] gap-3">
        <Tile icon={<Users size={16} />} label="In the pipeline" value={String(k.active)} hint={`${total} applications in all`} />
        <Tile icon={<CalendarClock size={16} />} label="Interviews, next 14 days" value={String(k.interviewsNext14)} />
        <Tile icon={<HandCoins size={16} />} label="Offers out" value={String(k.offersOut)} hint={k.offerAcceptance === null ? "no decisions yet" : `${k.offerAcceptance}% accepted`} />
        <Tile icon={<CircleCheck size={16} />} label="Hired this month" value={String(k.hiredThisMonth)} hint={`${k.hiredTotal} hired in all`} />
        <Tile icon={<Clock3 size={16} />} label="Average days to hire" value={k.avgDaysToHire === null ? "–" : String(k.avgDaysToHire)} />
      </div>

      <Card>
        <h2 className="mb-4 text-[17px] font-semibold text-ink">Where people are</h2>
        <ol className="grid gap-2.5" aria-label="Applications per stage">
          {STAGES.map((s) => (
            <li key={s} className="grid grid-cols-[110px_1fr_40px] items-center gap-3 text-[14px]">
              <span className="text-ink">{STAGE_LABEL[s]}</span>
              <div className="h-2.5 overflow-hidden rounded-full bg-chip" role="presentation"><div className={`h-full rounded-full ${s === "REJECTED" ? "bg-muted" : "bg-brand"}`} style={{ width: `${counts[s] ? Math.max(3, (counts[s] / max) * 100) : 0}%` }} /></div>
              <span className="text-right tabular-nums text-muted">{counts[s]}</span>
            </li>
          ))}
        </ol>
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <h2 className="mb-1 flex items-center gap-2 text-[17px] font-semibold text-ink"><Hourglass size={17} aria-hidden className="text-warning" />Waiting a while</h2>
          <p className="mb-3 text-[13px] text-muted">People who have been in one stage longer than usual. Not a ranking, only how long they have waited.</p>
          {overview.attention.length ? (
            <ul className="divide-y divide-line">{overview.attention.slice(0, 8).map((a) => (
              <li key={a.id} className="flex flex-wrap items-baseline justify-between gap-2 py-2.5 text-[15px]">
                <Link href={`/hiring/applications/${a.id}`} className="text-brand-strong underline underline-offset-4">{a.name}</Link>
                <span className="text-[13px] text-muted">{a.jobTitle} · {STAGE_LABEL[a.stage]} for {a.days} days</span>
              </li>))}</ul>
          ) : <p className="text-[14px] text-muted">Nobody is waiting longer than usual.</p>}
        </Card>
        <Card>
          <h2 className="mb-3 flex items-center gap-2 text-[17px] font-semibold text-ink"><CalendarClock size={17} aria-hidden className="text-brand-strong" />Upcoming interviews</h2>
          {overview.upcoming.length ? (
            <ul className="divide-y divide-line">{overview.upcoming.slice(0, 8).map((i) => (
              <li key={i.id} className="flex flex-wrap items-baseline justify-between gap-2 py-2.5 text-[15px]">
                <Link href={`/hiring/applications/${i.applicationId}`} className="text-brand-strong underline underline-offset-4">{i.name}</Link>
                <span className="text-[13px] text-muted">{i.jobTitle} · {formatDhaka(new Date(i.scheduledAt), true)} (Dhaka) · {i.mode}</span>
              </li>))}</ul>
          ) : <p className="text-[14px] text-muted">No interviews in the next 14 days.</p>}
        </Card>
      </div>

      <Card>
        <h2 className="mb-1 text-[18px] font-semibold text-ink">Board ({total})</h2>
        <p className="mb-4 text-[14px] text-muted">Move a candidate with the menu on their card (rejecting asks for a reason). Open a card for the evidence check, interviews, scorecards and the offer.</p>
        {total === 0 ? <p className="py-6 text-center text-ink">No applications yet. They appear here when someone applies to an open job.</p> : (
          <>
            <div className="mb-3"><KanbanSort base={base} sort={sort} /></div>
            <KanbanBoard jobId={jobFilter ?? ""} columns={columns} canMove />
          </>
        )}
      </Card>
    </div>
  );
}
