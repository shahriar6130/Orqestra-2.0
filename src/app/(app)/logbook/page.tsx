import Link from "next/link";
import { connection } from "next/server";
import { NoAccess } from "@/components/ui/NoAccess";
import { allowed } from "@/server/page-access";
import { Card } from "@/components/ui/Card";
import { PageHeader } from "@/components/ui/PageHeader";
import { LogbookTabs } from "@/components/platform/LogbookTabs";
import { ACTIVITY_CATEGORIES } from "@/lib/activity-labels";
import { fmtDateTime } from "@/lib/format";
import { listAudit } from "@/server/audit";

export const instant = false;

type SP = { category?: string; actor?: string; from?: string; to?: string; page?: string };

// Issue #43: one Logbook. Activity (this page) reads as sentences; System diagnostics are the second tab.
export default async function LogbookPage({ searchParams }: { searchParams: Promise<SP> }) {
  await connection();
  if (!(await allowed("audit.view"))) return <NoAccess />;
  const sp = await searchParams;
  const data = await listAudit({ category: sp.category, actor: sp.actor, from: sp.from, to: sp.to, page: Number(sp.page) || 1 });
  const qs = (page: number) => new URLSearchParams({ ...Object.fromEntries(Object.entries(sp).filter(([, v]) => v)), page: String(page) }).toString();
  const sel = "h-11 rounded-control border border-line bg-surface px-3 text-[15px] text-ink outline-none focus:border-brand";
  const filtered = Boolean(sp.category || sp.actor || sp.from || sp.to);

  return (
    <div className="flex flex-col">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <PageHeader title="Logbook" />
        <Link href="/logbook/accounts" className="text-brand-strong underline underline-offset-4">Account directory</Link>
      </div>
      <LogbookTabs current="/logbook" />
      <Card>
        <form className="mb-5 flex flex-wrap items-end gap-3">
          <select name="category" defaultValue={sp.category ?? ""} aria-label="Type of activity" className={sel}><option value="">All activity</option>{Object.entries(ACTIVITY_CATEGORIES).map(([k, label]) => <option key={k} value={k}>{label}</option>)}</select>
          <select name="actor" defaultValue={sp.actor ?? ""} aria-label="Person" className={sel}><option value="">Everyone</option>{data.actors.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
          <input name="from" type="date" defaultValue={sp.from} aria-label="From" className={sel} />
          <input name="to" type="date" defaultValue={sp.to} aria-label="To" className={sel} />
          <button type="submit" className="inline-flex h-11 items-center rounded-control border border-line px-4 text-[15px] text-ink hover:bg-tint">Filter</button>
          {filtered ? <Link href="/logbook" className="inline-flex h-11 items-center text-[15px] text-brand-strong underline underline-offset-4">Clear</Link> : null}
        </form>
        {data.rows.length === 0 ? <p className="text-muted">{filtered ? "Nothing matches those filters." : "No activity yet."}</p> : (
          <ul className="divide-y divide-line">
            {data.rows.map((r) => (
              <li key={r.id} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 py-3">
                <p className="min-w-0 text-[15px] text-ink"><span className="font-medium">{r.actor}</span> {r.action} <span className="text-muted">· {r.about}</span></p>
                <time dateTime={r.at} className="shrink-0 text-[13px] tabular-nums text-muted">{fmtDateTime(r.at)}</time>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-4 flex items-center justify-between text-[13px] text-muted">
          <span className="tabular-nums">{data.total} {data.total === 1 ? "entry" : "entries"} · page {data.page} of {data.pages}</span>
          <span className="flex gap-4">
            {data.page > 1 ? <Link href={`/logbook?${qs(data.page - 1)}`} className="text-brand-strong">Newer</Link> : null}
            {data.page < data.pages ? <Link href={`/logbook?${qs(data.page + 1)}`} className="text-brand-strong">Older</Link> : null}
          </span>
        </div>
      </Card>
    </div>
  );
}
