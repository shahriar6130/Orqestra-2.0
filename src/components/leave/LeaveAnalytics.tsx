// Issue #36: the team leave dashboard. Server component; bars are plain CSS so they print and read with a screen reader.
import { CalendarCheck2, CalendarClock, Hourglass, Percent, Plane } from "lucide-react";
import type { ReactNode } from "react";
import { Card } from "@/components/ui/Card";
import type { LeaveAnalytics as Data } from "@/lib/leave-analytics";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function Tile({ icon, label, value, hint }: { icon: ReactNode; label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-card border border-line bg-surface p-4">
      <div className="flex items-center gap-2 text-[13px] text-muted"><span className="text-brand-strong" aria-hidden>{icon}</span>{label}</div>
      <p className="mt-2 text-[28px] font-semibold leading-8 tabular-nums text-ink">{value}</p>
      {hint ? <p className="mt-1 text-[13px] text-muted">{hint}</p> : null}
    </div>
  );
}

function Bars({ rows, unit = "days", empty }: { rows: { label: string; value: number; note?: string }[]; unit?: string; empty: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  if (!rows.length) return <p className="text-[14px] text-muted">{empty}</p>;
  return (
    <ul className="space-y-2.5">
      {rows.map((r) => (
        <li key={r.label}>
          <div className="flex items-baseline justify-between gap-3 text-[14px]"><span className="min-w-0 truncate text-ink">{r.label}</span><span className="shrink-0 tabular-nums text-muted">{r.value} {unit}{r.note ? ` · ${r.note}` : ""}</span></div>
          <div className="mt-1 h-2 overflow-hidden rounded-full bg-chip" role="presentation"><div className="h-full rounded-full bg-brand" style={{ width: `${Math.max(3, (r.value / max) * 100)}%` }} /></div>
        </li>
      ))}
    </ul>
  );
}

export function LeaveAnalytics({ data }: { data: Data }) {
  const { kpis: k } = data;
  const peak = Math.max(1, ...data.byMonth.map((m) => m.days));
  return (
    <section aria-label={`Leave analytics ${data.year}`} className="flex flex-col gap-5">
      <div className="grid grid-cols-[repeat(auto-fit,minmax(190px,1fr))] gap-3">
        <Tile icon={<Hourglass size={16} />} label="Waiting for a decision" value={String(k.pending)} />
        <Tile icon={<Plane size={16} />} label="Away today" value={String(k.awayToday)} />
        <Tile icon={<CalendarCheck2 size={16} />} label={`Approved days in ${data.year}`} value={String(k.approvedDays)} hint={`${k.requests} requests`} />
        <Tile icon={<Percent size={16} />} label="Approval rate" value={k.approvalRate === null ? "–" : `${k.approvalRate}%`} hint="of decided requests" />
        <Tile icon={<CalendarClock size={16} />} label="Average time to decide" value={k.avgDecisionHours === null ? "–" : k.avgDecisionHours < 48 ? `${k.avgDecisionHours} h` : `${Math.round(k.avgDecisionHours / 24)} d`} />
      </div>
      <Card>
        <h2 className="mb-1 text-[17px] font-semibold text-ink">Approved days by month, {data.year}</h2>
        <p className="mb-4 text-[13px] text-muted">Counted in the month the leave starts.</p>
        <ol className="grid h-40 grid-cols-12 items-end gap-2" aria-label="Approved leave days per month">
          {data.byMonth.map((m) => (
            <li key={m.month} className="flex h-full flex-col items-center justify-end gap-1">
              <span className="text-[12px] tabular-nums text-muted">{m.days || ""}</span>
              <div className="w-full rounded-t bg-brand" style={{ height: `${m.days ? Math.max(4, (m.days / peak) * 100) : 0}%`, minHeight: m.days ? 4 : 0 }} title={`${MONTHS[m.month - 1]}: ${m.days} days`} />
              <span className="text-[12px] text-muted">{MONTHS[m.month - 1]}</span>
            </li>
          ))}
        </ol>
      </Card>
      <div className="grid gap-5 lg:grid-cols-3">
        <Card><h2 className="mb-4 text-[17px] font-semibold text-ink">By leave type</h2><Bars empty="No approved leave yet." rows={data.byType.map((t) => ({ label: t.type, value: t.days, note: `${t.share}%` }))} /></Card>
        <Card><h2 className="mb-4 text-[17px] font-semibold text-ink">By department</h2><Bars empty="No approved leave yet." rows={data.byDepartment.map((d) => ({ label: d.department, value: d.days, note: `${d.people} ${d.people === 1 ? "person" : "people"}` }))} /></Card>
        <Card><h2 className="mb-4 text-[17px] font-semibold text-ink">Most days taken</h2><Bars empty="No approved leave yet." rows={data.topTakers.map((p) => ({ label: p.name, value: p.days }))} /></Card>
      </div>
    </section>
  );
}
