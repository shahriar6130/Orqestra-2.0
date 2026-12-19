import { ArrowUpRight, Briefcase, CalendarClock, ChevronRight } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { AttendanceChart } from "@/components/dashboard/AttendanceChart";
import { CountUp } from "@/components/dashboard/CountUp";
import { Greeting } from "@/components/dashboard/Greeting";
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

function Panel({ title, aside, href, children, className = "", delay = 0 }: { title: string; aside?: string; href?: string; children: React.ReactNode; className?: string; delay?: number }) {
  return (
    <section className={`rise rounded-card border border-line bg-surface p-6 ${className}`} style={{ animationDelay: `${delay}ms` }}>
      <div className="mb-5 flex items-baseline justify-between gap-3">
        <h2 className="text-[17px] font-semibold text-ink">{title}</h2>
        {href ? (
          <Link href={href} className="group inline-flex items-center gap-0.5 text-[13px] text-muted transition-colors duration-fast hover:text-brand-strong">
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

export default async function DashboardPage() {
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
    { label: "Awaiting decision", value: d.pendingCount, suffix: "", note: d.pendingCount ? "Leave requests" : "All caught up" },
  ];

  return (
    <div className="flex flex-col gap-8 pb-6">
      <Greeting name={first} dateLabel={d.todayLabel} />

      {/* Today at a glance: figures, not boxes. */}
      <section aria-label="Today" className="grid grid-cols-2 gap-y-8 md:grid-cols-4">
        {stats.map((s, i) => (
          <div key={s.label} className="rise border-line pl-6 first:pl-0 md:border-l md:first:border-l-0 max-md:odd:pl-0 max-md:even:border-l" style={{ animationDelay: `${120 + i * 80}ms` }}>
            <p className="text-[13px] text-muted">{s.label}</p>
            <p className="mt-1.5 font-display text-[52px] font-normal leading-none tracking-normal text-ink">
              <CountUp value={s.value} />
              {s.suffix ? <span className="ml-1.5 font-sans text-[18px] tracking-normal text-muted">{s.suffix}</span> : null}
            </p>
            <p className="mt-2 text-[13px] text-muted">{s.note}</p>
          </div>
        ))}
      </section>

      <div className="grid gap-6 xl:grid-cols-3">
        <Panel title="Attendance" aside={d.series.some((s) => s.present) ? `${d.averagePct}% average, last ${d.series.length} working days` : undefined} className="xl:col-span-2" delay={300}>
          <AttendanceChart series={d.series} />
        </Panel>

        <Panel title="In today" href="/attendance" delay={380}>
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
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <Panel title="Waiting for you" href="/leave/team" delay={440}>
          {d.pending.length === 0 ? (
            <Empty>Nothing needs a decision.</Empty>
          ) : (
            <ul className="-mx-2 flex flex-col">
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
                    <ArrowUpRight size={16} aria-hidden className="text-muted opacity-0 transition-all duration-fast group-hover:translate-x-0.5 group-hover:opacity-100" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Teams" aside={d.headcount ? `${d.headcount} people` : undefined} href="/employees" delay={500}>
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

        <Panel title="Hiring" href="/hiring" delay={560}>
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
      </div>

      <Panel title="Recent activity" aside={d.activity.length ? undefined : ""} delay={620}>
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
    </div>
  );
}
