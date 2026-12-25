import { Download } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { NoAccess } from "@/components/ui/NoAccess";
import { Card } from "@/components/ui/Card";
import { PageHeader } from "@/components/ui/PageHeader";
import { ScrollableTable } from "@/components/ui/ScrollableTable";
import { Forbidden } from "@/server/guard";
import { getT } from "@/server/i18n";
import { buildReport, cleanMonth, cleanYear, REPORT_LABEL, REPORTS, type ReportKind } from "@/server/reports";

export const instant = false;
export const metadata = { title: "Reports" };
const field = "h-10 rounded-control border border-line bg-surface px-3 text-[15px] text-ink outline-none focus:border-brand";

// HR and the Super Admin: pick a report, see it here, take it away as CSV (for a spreadsheet) or PDF (to print or send).
export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ r?: string; month?: string; year?: string }> }) {
  await connection();
  const sp = await searchParams;
  const kind: ReportKind = (REPORTS as readonly string[]).includes(sp.r ?? "") ? (sp.r as ReportKind) : "attendance";
  const meta = REPORT_LABEL[kind];
  const month = cleanMonth(sp.month); const year = cleanYear(sp.year);
  let report;
  try { report = await buildReport(kind, { month, year }); } catch (e) { if (e instanceof Forbidden) return <NoAccess />; throw e; }
  const t = await getT();
  const qs = new URLSearchParams({ ...(meta.period === "month" ? { month } : {}), ...(meta.period === "year" ? { year } : {}) }).toString();
  const dl = (format: "csv" | "pdf") => `/api/reports/${kind}?${qs ? `${qs}&` : ""}format=${format}`;
  const btn = "inline-flex h-10 items-center gap-2 rounded-control border border-line px-4 text-[15px] text-ink hover:bg-tint";
  return (
    <>
      <PageHeader title="Reports" description="Pick a report, check it here, then download it for a spreadsheet (CSV) or to print and send (PDF)." />
      <nav aria-label="Report" className="mb-4 flex flex-wrap gap-2">
        {REPORTS.map((k) => <Link key={k} href={`/reports?r=${k}`} aria-current={k === kind ? "page" : undefined} className={`inline-flex h-10 items-center rounded-control border px-4 text-[15px] ${k === kind ? "border-action bg-action text-on-action" : "border-line text-ink hover:bg-tint"}`}>{REPORT_LABEL[k].title}</Link>)}
      </nav>
      <Card>
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div><h2 className="text-[17px] font-semibold text-ink">{report.title}, {report.subtitle}</h2><p className="text-[14px] text-muted">{meta.about}</p></div>
          <div className="flex flex-wrap items-end gap-2">
            {meta.period !== "none" ? (
              <form method="get" className="flex items-end gap-2">
                <input type="hidden" name="r" value={kind} />
                {meta.period === "month" ? <label className="text-[13px] text-muted">Month<input type="month" name="month" defaultValue={month} className={`${field} mt-1 block`} /></label> : <label className="text-[13px] text-muted">Year<input type="number" name="year" defaultValue={year} min={2000} max={2100} className={`${field} mt-1 block w-28`} /></label>}
                <button type="submit" className={btn}>Show</button>
              </form>
            ) : null}
            <a href={dl("csv")} className={btn}><Download size={16} aria-hidden />CSV</a>
            <a href={dl("pdf")} className={btn}><Download size={16} aria-hidden />PDF</a>
          </div>
        </div>
        {report.rows.length ? (
          <ScrollableTable label={`${report.title} report table`} hint={t("table.scroll_hint")}>
            <table className="w-full min-w-[560px] text-left text-[14px]">
              <thead><tr className="border-b border-line">{report.cols.map((c) => <th key={c.header} scope="col" className={`py-2 pr-3 font-medium text-muted ${c.align === "right" ? "text-right" : ""}`}>{c.header}</th>)}</tr></thead>
              <tbody className="divide-y divide-line">
                {report.rows.map((r, i) => <tr key={i} className={i === report.rows.length - 1 ? "font-semibold text-ink" : "text-ink"}>{r.map((v, j) => <td key={j} className={`py-2 pr-3 tabular-nums ${report.cols[j]?.align === "right" ? "text-right" : ""}`}>{v}</td>)}</tr>)}
              </tbody>
            </table>
          </ScrollableTable>
        ) : <p className="py-8 text-center text-[14px] text-muted">There is nothing to report for this period.</p>}
      </Card>
    </>
  );
}
