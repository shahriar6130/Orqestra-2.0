import { ArrowRight, CalendarDays, ClipboardList, Clock, Inbox } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { CheckInPanel } from "@/components/attendance/CheckInPanel";
import { fmtDate } from "@/lib/format";
import { getSignedInUser } from "@/server/current-user";
import { keepAdminsOutOfPortal } from "@/server/portal-access";
import { getMyToday } from "@/server/hr/attendance";
import { getPolicy } from "@/server/hr/policy";
import { getLocale, getT } from "@/server/i18n";
import { listAnnouncements } from "@/server/announcements";
import { unreadMessageCount } from "@/server/messages";
import { listMyTasks } from "@/server/work-tasks";
import { TaskRow } from "@/components/tasks/TaskRow";
import { Megaphone } from "lucide-react";
import { staffEntry } from "@/lib/site-hosts";

export const instant = false;

const shortcuts = [
  { href: "/portal/tasks", label: "nav.tasks", icon: ClipboardList },
  { href: "/inbox", label: "nav.inbox", icon: Inbox },
  { href: "/portal/leave#request-leave", label: "leave.request_title", icon: CalendarDays, needsEmployee: true },
];

export default async function EmployeePortalPage() {
  await connection();
  const user = await getSignedInUser();
  if (!user) redirect(staffEntry());
  keepAdminsOutOfPortal(user.role);
  const [t, locale, [today, policy], work, news, unreadMessages] = await Promise.all([
    getT(), getLocale(),
    user.employee ? Promise.all([getMyToday(), getPolicy()]) : [null, null] as const,
    listMyTasks(), listAnnouncements(3), unreadMessageCount(user.id),
  ]);
  const upcoming = [...work.toAnswer, ...work.active].filter((task) => task.dueOn).sort((a, b) => a.dueOn!.localeCompare(b.dueOn!)).slice(0, 5);

  return (
    <div className="grid gap-4 md:gap-5">
      <header className="office-banner">
        <h1>{t("nav.employee_portal")}</h1>
        <p className="min-w-0 break-words text-[15px] text-muted">{user.name}</p>
      </header>

      <div className="grid gap-[inherit] xl:grid-cols-3">
        <section aria-labelledby="portal-today" className="min-w-0 overflow-hidden rounded-card border border-line bg-surface">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-tint px-5 py-4 sm:px-6">
            <h2 id="portal-today" className="flex items-center gap-2.5 text-[19px] font-semibold text-ink">
              <Clock size={19} strokeWidth={1.65} className="shrink-0 text-brand-strong" aria-hidden />
              {t("portal.today_attendance")}
            </h2>
            {today && <time className="text-sm text-brand-strong" dateTime={today.date}>{fmtDate(today.date, "UTC", locale)}</time>}
          </div>
          <div className="px-5 py-5 sm:px-6 sm:py-6">
            {today && policy ? <CheckInPanel today={today} tz={policy.timezone} /> : <p className="text-ink">{t("attendance.no_record")}</p>}
          </div>
          {today && <Link href="/portal/attendance" className="flex min-h-12 items-center justify-between gap-3 border-t border-line px-5 text-sm text-brand-strong hover:bg-tint focus-visible:-outline-offset-2 sm:px-6">
            {t("portal.attendance_history")} <ArrowRight size={16} aria-hidden />
          </Link>}
        </section>

        <section aria-labelledby="portal-shortcuts" className="min-w-0 rounded-card border border-line bg-surface p-5 xl:col-span-2">
          <h2 id="portal-shortcuts" className="mb-4 text-[19px] font-semibold text-ink">{t("portal.quick_links")}</h2>
          <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))] gap-3">
            {shortcuts.filter((link) => !link.needsEmployee || user.employee).map(({ href, label, icon: Icon }) => (
              <li key={href}>
                <Link href={href} className="grid h-full min-h-24 grid-cols-[minmax(0,1fr)_auto] content-between gap-3 rounded-control border border-line bg-white/45 p-3 text-[14px] leading-snug text-ink transition-colors hover:bg-tint focus-visible:-outline-offset-2">
                  <Icon size={18} strokeWidth={1.65} className="shrink-0 text-brand-strong" aria-hidden />
                  <ArrowRight size={15} className="text-muted" aria-hidden />
                  <span className="col-span-2 min-w-0 break-words">{t(label)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section aria-labelledby="portal-work" className="space-y-5">
        <h2 id="portal-work" className="border-b border-line pb-3 text-[19px] font-semibold text-ink">My work</h2>
        <div className="grid grid-cols-2 gap-4 md:gap-5 lg:grid-cols-3 2xl:grid-cols-6">
          {[
            { label: "To answer", value: work.stats.toAnswer, href: "/portal/tasks" },
            { label: "In progress", value: work.stats.active, href: "/portal/tasks" },
            { label: "Due this week", value: work.stats.dueThisWeek, href: "/portal/tasks" },
            { label: "Overdue", value: work.stats.overdue, href: "/portal/tasks", warn: work.stats.overdue > 0 },
            { label: "Done this month", value: work.stats.doneThisMonth, href: "/portal/tasks", hint: work.stats.onTimeRate === null ? undefined : `${work.stats.onTimeRate}% on time` },
            { label: "Unread mail", value: unreadMessages, href: "/inbox" },
          ].map((s) => (
            <Link key={s.label} href={s.href} className="rounded-card border border-line bg-surface p-4 hover:bg-tint">
              <p className="text-[13px] text-muted">{s.label}</p>
              <p className={`mt-1 text-[28px] font-semibold leading-8 tabular-nums ${s.warn ? "text-danger" : "text-ink"}`}>{s.value}</p>
              {s.hint ? <p className="mt-1 text-[13px] text-muted">{s.hint}</p> : null}
            </Link>
          ))}
        </div>
        <div className="grid items-start gap-6 lg:grid-cols-2">
          <div className="rounded-card border border-line p-5">
            <div className="flex items-center justify-between gap-3"><h3 className="text-[17px] font-semibold text-ink">Deadlines</h3><Link href="/tasks/new" className="text-[14px] text-brand-strong underline underline-offset-4">Assign a task</Link></div>
            {upcoming.length ? <ul className="mt-1 divide-y divide-line">{upcoming.map((task) => <TaskRow key={task.id} task={task} viewerId={user.id} />)}</ul> : <p className="mt-3 text-[14px] text-muted">No tasks with a deadline.</p>}
          </div>
          <div className="rounded-card border border-line p-5">
            <div className="flex items-center justify-between gap-3"><h3 className="flex items-center gap-2 text-[17px] font-semibold text-ink"><Megaphone size={17} aria-hidden className="text-brand-strong" />Announcements</h3><Link href="/announcements" className="text-[14px] text-brand-strong underline underline-offset-4">All</Link></div>
            {news.published.length ? <ul className="mt-1 divide-y divide-line">{news.published.map((a) => (
              <li key={a.id} className="py-3"><p className="flex items-center gap-2 text-[15px] font-medium text-ink">{a.unread ? <span className="size-2 rounded-full bg-brand" role="img" aria-label="Unread" /> : null}{a.title}</p><p className="line-clamp-2 text-[14px] text-muted">{a.body}</p></li>))}</ul> : <p className="mt-3 text-[14px] text-muted">Nothing announced yet.</p>}
          </div>
        </div>
      </section>
    </div>
  );
}
