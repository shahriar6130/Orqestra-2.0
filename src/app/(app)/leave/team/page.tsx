import { NavTitle } from "@/components/layout/NavTitle";
import { Suspense } from "react";
import { CardFrame } from "@/components/layout/frames";
import { connection } from "next/server";
import { cookies } from "next/headers";
import { DecideRow } from "@/components/leave/DecideRow";
import { LeaveChip } from "@/components/leave/LeaveChip";
import { MarkSeen } from "@/components/leave/MarkSeen";
import { Card } from "@/components/ui/Card";
import { NoAccess } from "@/components/ui/NoAccess";
import { fmtDate } from "@/lib/format";
import { LeaveAnalytics } from "@/components/leave/LeaveAnalytics";
import { getLeaveAnalytics, listTeamLeave, whoIsAway } from "@/server/hr/leave";
import { allowed } from "@/server/page-access";
import { getLocale, getT } from "@/server/i18n";
import type { Locale } from "@/lib/i18n";

export const instant = false;

type T = (key: string, vars?: Record<string, string | number>) => string;
const span = (a: string, b: string, t: T, locale: Locale) =>
  a === b ? fmtDate(a, undefined, locale) : t("leave.range", { from: fmtDate(a, undefined, locale), to: fmtDate(b, undefined, locale) });
const days = (t: T, n: number) => t(n === 1 ? "leave.days_one" : "leave.days_other", { n });

// The title and a card frame are on screen at once; only what is inside waits for the database.
export default function TeamLeavePage() {
  return (
    <div className="flex flex-col gap-6">
      <NavTitle fallback="Team leave" />
      <Suspense fallback={<CardFrame />}><TeamLeavePageBody /></Suspense>
    </div>
  );
}

async function TeamLeavePageBody() {
  await connection();
  const t = await getT();
  const locale = await getLocale();
  if (!(await allowed("leave.decide"))) return <NoAccess />;
  const seen = Number((await cookies()).get("orq_leave_seen")?.value ?? 0);
  const [rows, away, analytics] = await Promise.all([listTeamLeave(), whoIsAway(14), getLeaveAnalytics()]);
  const pending = rows.filter((r) => r.state === "PENDING");
  const rest = rows.filter((r) => r.state !== "PENDING");

  return (
    <div className="flex flex-col gap-6">
      <MarkSeen />
      <LeaveAnalytics data={analytics} />
      <Card>
        <h2 className="mb-4 text-[17px] font-semibold text-ink">{t("leave.waiting_title")} <span className="font-normal text-muted tabular-nums">({pending.length})</span></h2>
        {pending.length === 0 ? <p className="text-muted">{t("leave.nothing_waiting")}</p> : (
          <ul className="divide-y divide-line">
            {pending.map((r) => (
              <li key={r.id} className="py-3.5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-ink">{r.name}
                      {new Date(r.createdAt).getTime() > seen ? <span className="ml-2 rounded-full bg-tint px-2 py-0.5 text-[12px] font-medium text-brand-strong">{t("leave.new")}</span> : null}
                    </p>
                    <p className="text-[13px] text-muted">{r.type} · {span(r.start, r.end, t, locale)} · <span className="tabular-nums">{days(t, r.days)}</span></p>
                    {r.reason ? <p className="mt-1 text-[14px] text-ink">{r.reason}</p> : null}
                  </div>
                  <LeaveChip state={r.state} />
                </div>
                {r.canDecide ? <DecideRow id={r.id} /> : <p className="mt-2 text-[13px] text-muted">{t("leave.other_decides")}</p>}
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card>
        <h2 className="mb-4 text-[17px] font-semibold text-ink">{t("leave.who_away")}</h2>
        <ul className="divide-y divide-line">
          {away.map((d) => (
            <li key={d.date} className="grid grid-cols-[120px_1fr] gap-3 py-2.5">
              <span className="text-ink">{fmtDate(d.date, undefined, locale)}</span>
              <span className={d.people.length ? "text-ink" : "text-muted"}>{d.people.length ? d.people.join(", ") : t("leave.everyone_in")}</span>
            </li>
          ))}
        </ul>
      </Card>

      {rest.length > 0 ? (
        <Card>
          <h2 className="mb-4 text-[17px] font-semibold text-ink">{t("leave.recent")}</h2>
          <ul className="divide-y divide-line">
            {rest.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                <div><p className="text-ink">{r.name}</p><p className="text-[13px] text-muted">{r.type} · {span(r.start, r.end, t, locale)}</p></div>
                <LeaveChip state={r.state} />
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
    </div>
  );
}
