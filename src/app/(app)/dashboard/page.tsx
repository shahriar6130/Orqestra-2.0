import { ArrowUpRight, Briefcase, CalendarClock, ChevronRight, Clock3, UsersRound, Sun, Inbox } from "lucide-react";
import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { AttendanceChart } from "@/components/dashboard/AttendanceChart";
import { CountUp } from "@/components/dashboard/CountUp";
import { Greeting } from "@/components/dashboard/Greeting";
import { DotsLoader } from "@/components/ui/DotsLoader";
import { getSignedInUser } from "@/server/current-user";
import { getDashboard } from "@/server/dashboard";
import { staffEntry } from "@/lib/site-hosts";

// Gated on the database, so the route is rendered per request.
export const instant = false;

const initials = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("");

function Avatar({ name }: { name: string }) {
  return (
    <span aria-hidden className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-tint text-[12px] font-semibold text-brand-strong">
      {initials(name)}
    </span>
  );
}

function Panel({ title, aside, href, children, className = "" }: { title: string; aside?: string; href?: string; children: React.ReactNode; className?: string; delay?: number }) {
  return (
    <section className={`rounded-card border border-line bg-surface p-5 sm:p-6 ${className}`}>
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="text-[17px] font-semibold text-ink">{title}</h2>
        {href ? (
          <Link href={href} className="group inline-flex min-h-9 items-center gap-0.5 rounded-control px-2 text-[13px] font-medium text-brand-strong transition-colors duration-fast hover:bg-tint">
            {aside ?? "View all"}
            <ChevronRight size={14} aria-hidden className="transition-transform duration-fast group-hover:translate-x-0.5" />
          </Link>
        ) : aside ? (
          <span className="text-[13px] text-muted">{aside}</span>
        ) : null}
      </div>
      {children}
    </section>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="py-6 text-center text-[14px] text-muted">{children}</p>;
}

function sentence(a: { verb: string; actor: string; meta: Record<string, unknown> }): string {
  const m = a.meta;
  switch (a.verb) {
    case "leave.requested":
      return `${a.actor} requested leave${m.days ? ` for ${m.days} days` : ""}`;
    case "leave.decided":
      return `${a.actor} ${String(m.state ?? "decided").toLowerCase()} a leave request`;
    case "application.created":
      return "A new application arrived";
    case "application.stage_changed":
      return `${a.actor} moved a candidate to ${String(m.to ?? "the next stage").toLowerCase()}`;
    case "exit.opened":
      return `${a.actor} opened an exit case${m.employee ? ` for ${m.employee}` : ""}`;
    case "organisation.setup":
      return `${a.actor} set up the company`;
    case "user.signed_in":
      return `${a.actor} signed in`;
    default:
      return `${a.actor}: ${a.verb}`;
  }
}

function Shell({ greeting, strip, leave, attendance, today, teams, hiring, activity }: { greeting: React.ReactNode; strip: React.ReactNode; leave: React.ReactNode; attendance: React.ReactNode; today: React.ReactNode; teams: React.ReactNode; hiring: React.ReactNode; activity: React.ReactNode }) {
  return (
    <div className="grid grid-cols-1 gap-4 pb-6 md:gap-5 xl:grid-cols-12">
      <div className="xl:col-span-full">{greeting}</div>
      {strip}
      <div className="grid grid-cols-1 gap-[inherit] xl:col-span-full xl:grid-cols-subgrid">
        {leave}
        {attendance}
      </div>
      <div className="grid gap-[inherit] xl:col-span-full xl:grid-cols-3">
        {today}
        {teams}
        {hiring}
      </div>
      {activity}
    </div>
  );
}

const STAT_LABELS = ["Present today", "Late arrivals", "On leave", "Pending"];
const indicators = [UsersRound, Clock3, Sun, Inbox];

/** The four numbers across the top. With no data yet the labels are there and the numbers show a dash. */
function Strip({ stats }: { stats: { label: string; value: number; suffix: string; note: string }[] | null }) {
  return (
    <section aria-label="Today" className="office-summary grid grid-cols-2 overflow-hidden rounded-card border md:grid-cols-4 xl:col-span-full">
      {STAT_LABELS.map((label, i) => {
        const Icon = indicators[i];
        const s = stats?.[i];
        return (
          <div key={label} className="min-w-0 border-line p-4 even:border-l max-md:nth-[n+3]:border-t md:not-first:border-l xl:px-6 xl:py-5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[14px] font-medium">
              {label}
              <span className="hidden size-7 place-items-center rounded-icon border border-white/15 bg-white/10 text-sky-100 min-[365px]:grid md:max-xl:hidden">
                <Icon size={17} aria-hidden />
              </span>
            </div>
            <p className="mt-1 text-[29px] font-semibold leading-none tracking-tight">
              {s ? <CountUp value={s.value} ms={360} /> : <span className="opacity-60">–</span>}
              {s?.suffix ? <span className="ml-1.5 font-sans text-[18px] tracking-normal text-muted">{s.suffix}</span> : null}
            </p>
            <p className="mt-1 break-words text-[13px] text-muted">{s?.note ?? "\u00a0"}</p>
          </div>
        );
      })}
    </section>
  );
}

const Wait = () => <div role="status" aria-busy="true" aria-label="Loading" className="grid place-items-center py-10"><DotsLoader /></div>;

/** What the dashboard shows the moment it opens: every card and its title are already there, only what is inside is on its way. */
function DashboardFrame() {
  return (
    <Shell greeting={<Greeting />} strip={<Strip stats={null} />}
      leave={<Panel title="Leave requests" href="/leave/team" className="min-w-0 xl:col-span-5"><Wait /></Panel>}
      attendance={<Panel title="Attendance" className="min-w-0 xl:col-span-7"><Wait /></Panel>}
      today={<Panel title="In today" href="/attendance" className="min-w-0"><Wait /></Panel>}
      teams={<Panel title="Teams" href="/employees"><Wait /></Panel>}
      hiring={<Panel title="Hiring" href="/hiring"><Wait /></Panel>}
      activity={<Panel title="Recent activity" aside="" className="min-w-0 xl:col-span-full"><Wait /></Panel>} />
  );
}

export default function DashboardPage() {
  return <Suspense fallback={<DashboardFrame />}><DashboardBody /></Suspense>;
}

async function DashboardBody() {
  await connection();
  const user = await getSignedInUser();
  if (!user) redirect(staffEntry());
  if (user.role === "EMPLOYEE") redirect("/portal");
  const d = await getDashboard(user.id);
  const first = d.me.name.split(" ")[0];
  const maxDept = Math.max(1, ...d.departments.map((x) => x.count));

  const stats = [
    { label: "Present today", value: d.present, suffix: d.headcount ? `/ ${d.headcount}` : "", note: d.weekend ? "Weekend" : d.headcount ? `${Math.round((d.present / d.headcount) * 100)}% of the team` : "No employees yet" },
    { label: "Late arrivals", value: d.late, suffix: "", note: d.late ? "After the grace period" : "Everyone on time" },
    { label: "On leave", value: d.onLeave.length, suffix: "", note: d.onLeave.length ? d.onLeave.map((l) => l.name.split(" ")[0]).slice(0, 2).join(", ") : "Nobody away" },
    { label: "Pending", value: d.pendingCount, suffix: "", note: d.pendingCount ? "Leave requests" : "All caught up" },
  ];

  return (
    <Shell greeting={<Greeting name={first} dateLabel={d.todayLabel} />} strip={<Strip stats={stats} />}
      leave={
        <Panel title="Leave requests" href="/leave/team" aside={d.pendingCount ? `Review (${d.pendingCount})` : "View all"} className="min-w-0 xl:col-span-5">
          {d.pending.length === 0 ? (
            <Empty>Nothing needs a decision.</Empty>
          ) : (
            <ul className="-mx-2 flex flex-col divide-y divide-line">
              {d.pending.map((p) => (
                <li key={p.id}>
                  <Link href="/leave/team" className="group flex items-center gap-3 rounded-control px-2 py-2.5 transition-colors duration-fast hover:bg-tint">
                    <Avatar name={p.name} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[14px] font-medium text-ink">{p.name}</p>
                      <p className="truncate text-[12px] text-muted">
                        {p.type} · {p.range} · {p.days} {p.days === 1 ? "day" : "days"}
                      </p>
                    </div>
                    <ArrowUpRight size={16} aria-hidden className="text-muted transition-transform duration-fast group-hover:translate-x-0.5" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      }
      attendance={
        <Panel title="Attendance" aside={d.series.some((s) => s.present) ? `${d.averagePct}% average, last ${d.series.length} working days` : undefined} className="min-w-0 xl:col-span-7">
          <AttendanceChart series={d.series} />
        </Panel>
      }
      today={
        <Panel title="In today" href="/attendance" className="min-w-0">
          {d.weekend ? (
            <Empty>It&rsquo;s the weekend.</Empty>
          ) : d.checkIns.length === 0 ? (
            <Empty>No check-ins yet today.</Empty>
          ) : (
            <ul className="flex flex-col gap-3.5">
              {d.checkIns.map((c) => (
                <li key={c.name} className="flex items-center gap-3">
                  <Avatar name={c.name} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14px] font-medium text-ink">{c.name}</p>
                    <p className="truncate text-[12px] text-muted">{c.department || c.title}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-[13px] tabular-nums text-ink">{c.time}</p>
                    {c.late ? <p className="text-[11px] font-medium text-warning">Late</p> : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      }
      teams={
        <Panel title="Teams" aside={d.headcount ? `${d.headcount} people` : undefined} href="/employees">
          {d.departments.length === 0 ? (
            <Empty>No teams yet.</Empty>
          ) : (
            <ul className="flex flex-col gap-4">
              {d.departments.map((t, i) => (
                <li key={t.name}>
                  <div className="mb-1.5 flex items-baseline justify-between text-[14px]">
                    <span className="text-ink">{t.name}</span>
                    <span className="tabular-nums text-muted">{t.count}</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-chip">
                    <div className="grow-x h-full rounded-full bg-brand" style={{ width: `${(t.count / maxDept) * 100}%`, animationDelay: `${560 + i * 70}ms` }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
          {d.onNotice ? <p className="mt-5 border-t border-line pt-4 text-[13px] text-muted">{d.onNotice} on notice, handover in progress</p> : null}
        </Panel>
      }
      hiring={
        <Panel title="Hiring" href="/hiring">
          {d.jobs.length === 0 ? (
            <Empty>No open roles.</Empty>
          ) : (
            <ul className="flex flex-col gap-3.5">
              {d.jobs.map((j) => (
                <li key={j.title} className="flex items-center gap-3">
                  <span aria-hidden className="inline-flex size-9 shrink-0 items-center justify-center rounded-icon bg-chip text-ink">
                    <Briefcase size={16} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14px] font-medium text-ink">{j.title}</p>
                    <p className="truncate text-[12px] text-muted">{[j.department, j.mode].filter(Boolean).join(" · ")}</p>
                  </div>
                  <span className="text-[13px] tabular-nums text-muted">{j.applicants} applied</span>
                </li>
              ))}
            </ul>
          )}
          {d.holidays[0] ? (
            <p className="mt-5 flex items-center gap-2 border-t border-line pt-4 text-[13px] text-muted">
              <CalendarClock size={15} aria-hidden />
              {d.holidays[0].name}, {d.holidays[0].date}
              {d.holidays[0].inDays > 0 ? ` (in ${d.holidays[0].inDays} days)` : ""}
            </p>
          ) : null}
        </Panel>
      }
      activity={
      <Panel title="Recent activity" aside={d.activity.length ? undefined : ""} className="min-w-0 xl:col-span-full">
        {d.activity.length === 0 ? (
          <Empty>Activity will show up here.</Empty>
        ) : (
          <ul className="flex flex-col">
            {d.activity.map((a, i) => (
              <li key={i} className="flex items-center gap-3 border-t border-line py-3 first:border-t-0 first:pt-0 last:pb-0">
                <span aria-hidden className="size-2 shrink-0 rounded-full bg-brand" />
                <p className="flex-1 truncate text-[14px] text-ink">{sentence(a)}</p>
                <span className="shrink-0 text-[13px] text-muted">{a.ago}</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      } />
  );
}
