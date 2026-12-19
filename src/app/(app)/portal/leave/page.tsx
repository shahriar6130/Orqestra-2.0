import { redirect } from "next/navigation";
import { connection } from "next/server";
import { CancelButton } from "@/components/leave/CancelButton";
import { LeaveChip } from "@/components/leave/LeaveChip";
import { FeedLink } from "@/components/leave/FeedLink";
import { RequestForm } from "@/components/leave/RequestForm";
import { Card } from "@/components/ui/Card";
import { PageHeader } from "@/components/ui/PageHeader";
import { fmtDate } from "@/lib/format";
import { db } from "@/server/db";
import { getSignedInUser } from "@/server/current-user";
import { keepAdminsOutOfPortal } from "@/server/portal-access";
import { leaveBalances, listLeaveTypes, listMyLeave } from "@/server/hr/leave";
import { hasFeedLink } from "@/server/ics-feed";
import { getLocale, getT } from "@/server/i18n";
import type { Locale } from "@/lib/i18n";
import { staffEntry } from "@/lib/site-hosts";

export const instant = false;

type T = (key: string, vars?: Record<string, string | number>) => string;
const span = (a: string, b: string, t: T, locale: Locale) =>
  a === b ? fmtDate(a, undefined, locale) : t("leave.range", { from: fmtDate(a, undefined, locale), to: fmtDate(b, undefined, locale) });
const days = (t: T, n: number) => t(n === 1 ? "leave.days_one" : "leave.days_other", { n });

export default async function LeavePage() {
  await connection();
  const t = await getT();
  const locale = await getLocale();
  const user = await getSignedInUser();
  if (!user) redirect(staffEntry());
  keepAdminsOutOfPortal(user.role);
  const hasRecord = Boolean(await db.employee.findUnique({ where: { userId: user.id }, select: { id: true } }));
  if (!hasRecord) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title={t("leave.title")} />
        <Card><p className="text-ink">{t("leave.no_record")}</p></Card>
      </div>
    );
  }
  const [balances, mine, types, hasFeed] = await Promise.all([leaveBalances(), listMyLeave(), listLeaveTypes(), hasFeedLink()]);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("leave.title")} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {balances.map((b) => (
          <Card key={b.typeId} className="!p-5">
            <p className="text-[13px] text-muted">{b.name}</p>
            {b.limited ? (
              <>
                <p className="mt-1 text-[28px] font-semibold tabular-nums text-ink">{b.remaining}<span className="text-[15px] font-normal text-muted"> {t("leave.of_left", { allowance: b.allowance })}</span></p>
                <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-chip" role="presentation"><div className="h-full rounded-full bg-brand" style={{ width: `${Math.min(100, (b.used / Math.max(1, b.allowance)) * 100)}%` }} /></div>
              </>
            ) : (
              <p className="mt-1 text-[15px] text-ink">{t("leave.no_limit")}<span className="block text-[13px] text-muted tabular-nums">{t("leave.taken_this_year", { n: b.used })}</span></p>
            )}
          </Card>
        ))}
      </div>

      <Card>
        <h2 id="request-leave" className="mb-4 scroll-mt-20 text-[17px] font-semibold text-ink">{t("leave.request_title")}</h2>
        <RequestForm types={types.map((ty) => ({ id: ty.id, name: ty.name }))} />
      </Card>

      <Card>
        <h2 className="mb-4 text-[17px] font-semibold text-ink">{t("leave.my_requests")}</h2>
        {mine.length === 0 ? <p className="text-muted">{t("leave.none_yet")}</p> : (
          <ul className="divide-y divide-line">
            {mine.map((r) => (
              <li key={r.id} className="py-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-ink">{r.type} · <span className="tabular-nums">{days(t, r.days)}</span></p>
                    <p className="text-[13px] text-muted">{span(r.start, r.end, t, locale)}</p>
                  </div>
                  <span className="flex items-center gap-3">{r.state === "PENDING" ? <CancelButton id={r.id} /> : null}<LeaveChip state={r.state} /></span>
                </div>
                {r.note ? <p className="mt-1 text-[13px] text-muted">{t("leave.manager_note", { note: r.note })}</p> : null}
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card>
        <h2 className="mb-4 text-[17px] font-semibold text-ink">{t("leave.calendar")}</h2>
        <FeedLink existing={hasFeed} />
      </Card>
    </div>
  );
}
