import { redirect } from "next/navigation";
import { connection } from "next/server";
import { CheckInPanel } from "@/components/attendance/CheckInPanel";
import { MonthView } from "@/components/attendance/MonthView";
import { Card } from "@/components/ui/Card";
import { PageHeader } from "@/components/ui/PageHeader";
import { isMonth } from "@/lib/attendance-summary";
import { localDate } from "@/lib/hr-policy";
import { getSignedInUser } from "@/server/current-user";
import { keepAdminsOutOfPortal } from "@/server/portal-access";
import { db } from "@/server/db";
import { getMonth, getMyToday } from "@/server/hr/attendance";
import { getPolicy } from "@/server/hr/policy";
import { getT } from "@/server/i18n";
import { staffEntry } from "@/lib/site-hosts";

export const instant = false;

export default async function PersonalAttendancePage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  await connection();
  const user = await getSignedInUser();
  if (!user) redirect(staffEntry());
  keepAdminsOutOfPortal(user.role);
  const [t, { month }, employee] = await Promise.all([
    getT(),
    searchParams,
    db.employee.findUnique({ where: { userId: user.id }, select: { id: true } }),
  ]);
  if (!employee) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title={t("attendance.title")} />
        <Card><p className="text-ink">{t("attendance.no_record")}</p></Card>
      </div>
    );
  }

  const policy = await getPolicy();
  const ym = isMonth(month) ? month : localDate(new Date(), policy).slice(0, 7);
  const [today, history] = await Promise.all([getMyToday(), getMonth("me", ym)]);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("attendance.title")} />
      <Card><CheckInPanel today={today} tz={policy.timezone} /></Card>
      <MonthView ym={ym} base="/portal/attendance" lines={history.lines} summary={history.summary} tz={policy.timezone} />
    </div>
  );
}
