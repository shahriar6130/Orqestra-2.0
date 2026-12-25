import { Suspense } from "react";
import { redirect } from "next/navigation";
import { NavTitle } from "@/components/layout/NavTitle";
import { AttendanceFrame } from "@/components/layout/frames";
import { DateTime } from "luxon";
import { TeamMonitor } from "@/components/attendance/TeamMonitor";
import { isMonth } from "@/lib/attendance-summary";
import { connection } from "next/server";
import { Card } from "@/components/ui/Card";
import { fmtDate } from "@/lib/format";
import { localDate } from "@/lib/hr-policy";
import { can } from "@/lib/roles";
import { getSignedInUser } from "@/server/current-user";
import { getTeamToday } from "@/server/hr/attendance";
import { getPolicy } from "@/server/hr/policy";
import { getLocale, getT } from "@/server/i18n";
import { staffEntry } from "@/lib/site-hosts";

export const instant = false;

type Search = Promise<{ month?: string; date?: string; employee?: string }>;

// The title and the card frame are on screen at once; only what is inside the card waits for the database.
export default function AttendancePage({ searchParams }: { searchParams: Search }) {
  return (
    <div className="flex flex-col gap-6">
      <NavTitle fallback="Team attendance" />
      <Suspense fallback={<AttendanceFrame />}><AttendanceBody searchParams={searchParams} /></Suspense>
    </div>
  );
}

async function AttendanceBody({ searchParams }: { searchParams: Search }) {
  await connection();
  const t = await getT();
  const locale = await getLocale();
  const sp = await searchParams;
  const user = await getSignedInUser();
  if (!user) redirect(staffEntry());
  if (!can("attendance.view_team", user.role)) {
    const month = sp.month ? `?month=${encodeURIComponent(sp.month)}` : "";
    redirect(`/portal/attendance${month}`);
  }
  // Issue #35: an employee opens on their own profile page, not under this table. Old links still work.
  if (sp.employee && /^[a-z0-9]{10,40}$/i.test(sp.employee)) {
    redirect(`/employees/${sp.employee}${isMonth(sp.month) ? `?month=${sp.month}` : ""}`);
  }
  const policy = await getPolicy();
  const day = /^\d{4}-\d{2}-\d{2}$/.test(sp.date ?? "") && DateTime.fromISO(sp.date!).isValid ? sp.date! : localDate(new Date(), policy);
  const team = await getTeamToday(day);
  const counts = team.reduce<Record<string, number>>((m, p) => ((m[p.status] = (m[p.status] ?? 0) + 1), m), {});

  return (
      <Card>
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <form className="flex items-center gap-2">
            <h2 className="text-[17px] font-semibold text-ink">{day === localDate(new Date(), policy) ? t("attendance.today") : fmtDate(day, policy.timezone, locale)}</h2>
            <input type="date" name="date" defaultValue={day} aria-label={t("attendance.pick_day")} className="h-9 rounded-control border border-line bg-surface px-2 text-[13px] text-ink outline-none focus:border-brand" />
            <button type="submit" className="h-9 rounded-control border border-line px-3 text-[13px] text-ink hover:bg-tint">{t("attendance.show")}</button>
          </form>
          <p className="text-[13px] text-muted tabular-nums">
            {t("attendance.team_counts", { onTime: counts.on_time ?? 0, late: counts.late ?? 0, absent: counts.absent ?? 0, leave: counts.on_leave ?? 0 })}
          </p>
        </div>
        <TeamMonitor key={day} team={team} timezone={policy.timezone} day={day} />
      </Card>
  );
}
