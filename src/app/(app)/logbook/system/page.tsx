import Link from "next/link";
import { connection } from "next/server";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { NoAccess } from "@/components/ui/NoAccess";
import { PageHeader } from "@/components/ui/PageHeader";
import { LogbookTabs } from "@/components/platform/LogbookTabs";
import { StatusPill } from "@/components/ui/Status";
import { Forbidden } from "@/server/guard";
import { allowed } from "@/server/page-access";
import {
  listLogbook, LOGBOOK_RETENTION_DAYS, LOGBOOK_SEVERITIES, LOGBOOK_SUBSYSTEMS, type LogbookSearchParams,
} from "@/server/platform/logbook";

export const instant = false;

const control = "min-w-0 w-full h-10 rounded-control border border-line bg-surface px-3 text-[15px] text-ink";
const link = "text-brand-strong underline underline-offset-4";
const tone = { info: "neutral", warning: "warning", error: "danger" } as const;
const formatUtc = new Intl.DateTimeFormat("en", {
  timeZone: "UTC", year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

export default async function LogbookPage({ searchParams }: { searchParams: Promise<LogbookSearchParams> }) {
  await connection();
  if (!(await allowed("logbook.view"))) return <NoAccess />;
  const params = await searchParams;
  let data;
  try {
    data = await listLogbook(params);
  } catch (error) {
    if (error instanceof Forbidden) return <NoAccess />;
    return (
      <div>
        <PageHeader title="Logbook" />
        <Card><p>Logbook unavailable. Try again later.</p></Card>
      </div>
    );
  }

  const { filters, rows, page, hasOlder, invalid } = data;
  function href(nextPage: number) {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(filters)) if (value) query.set(key, value);
    if (nextPage > 1) query.set("page", String(nextPage));
    return query.size ? `/logbook/system?${query}` : "/logbook/system";
  }

  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <PageHeader title="Logbook" />
        <Link href="/logbook/accounts" className={link}>Account directory</Link>
      </div>
      <LogbookTabs current="/logbook/system" />
      <Card className="min-w-0">
        <form method="get" aria-label="Filter diagnostic events" className="mb-5 flex flex-wrap items-end gap-3">
          <label className="grid w-full gap-1 text-[13px] text-muted sm:w-auto">
            Subsystem
            <select name="subsystem" defaultValue={filters.subsystem ?? ""} className={control}>
              <option value="">All subsystems</option>
              {Object.entries(LOGBOOK_SUBSYSTEMS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label className="grid w-full gap-1 text-[13px] text-muted sm:w-auto">
            Severity
            <select name="severity" defaultValue={filters.severity ?? ""} className={control}>
              <option value="">All severities</option>
              {Object.entries(LOGBOOK_SEVERITIES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label className="grid w-full gap-1 text-[13px] text-muted sm:w-auto">
            From (UTC)
            <input type="date" name="from" defaultValue={filters.from} className={control} />
          </label>
          <label className="grid w-full gap-1 text-[13px] text-muted sm:w-auto">
            To (UTC)
            <input type="date" name="to" defaultValue={filters.to} className={control} />
          </label>
          <label className="grid w-full gap-1 text-[13px] text-muted sm:w-auto">
            Reference ID
            <input name="reference" type="text" defaultValue={filters.reference} maxLength={64} autoComplete="off" spellCheck={false} placeholder="LB-…" className={control} />
          </label>
          <div className="flex items-center gap-3">
            <Button variant="secondary" type="submit">Filter</Button>
            <Link href="/logbook/system" className={`${link} text-[15px]`} prefetch={false}>Clear</Link>
          </div>
        </form>

        {invalid ? <p role="alert" className="text-danger">Check the date range, severity, subsystem, or reference ID and try again.</p>
          : rows.length === 0 ? <p className="text-muted">No diagnostic events match these filters.</p>
          : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[15px]">
                <caption className="sr-only">Diagnostic events, newest first</caption>
                <thead className="text-[13px] text-muted">
                  <tr>
                    {['When (UTC)', 'Subsystem', 'Event code', 'Severity', 'Outcome', 'Reference ID'].map((label) => (
                      <th key={label} scope="col" className="whitespace-nowrap pb-2 pr-4 font-medium">{label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {rows.map((row) => (
                    <tr key={row.reference}>
                      <td className="whitespace-nowrap py-2.5 pr-4 tabular-nums text-muted"><time dateTime={row.at}>{formatUtc.format(new Date(row.at))}</time></td>
                      <td className="py-2.5 pr-4 text-ink">{LOGBOOK_SUBSYSTEMS[row.subsystem]}</td>
                      <td className="py-2.5 pr-4 text-ink"><code className="text-[13px]">{row.code}</code></td>
                      <td className="py-2.5 pr-4"><StatusPill tone={tone[row.severity]}>{LOGBOOK_SEVERITIES[row.severity]}</StatusPill></td>
                      <td className="py-2.5 pr-4 text-ink">{row.outcome}</td>
                      <td className="whitespace-nowrap py-2.5 text-ink"><code className="text-[13px]">{row.reference}</code></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-[13px] text-muted">
          <p>Last {LOGBOOK_RETENTION_DAYS} days{page > 1 || hasOlder ? ` · Page ${page}` : ""}</p>
          {page > 1 || hasOlder ? (
            <nav aria-label="Logbook pages" className="flex gap-4">
              {page > 1 && <Link href={href(page - 1)} className={link} prefetch={false}>Newer</Link>}
              {hasOlder && <Link href={href(page + 1)} className={link} prefetch={false}>Older</Link>}
            </nav>
          ) : null}
        </div>
      </Card>
    </div>
  );
}
