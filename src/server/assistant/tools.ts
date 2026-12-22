// What the assistant can look up. Every tool is read-only and goes through the same server functions the pages use,
// so each one applies the signed-in person's own permissions: an employee's tools only ever return that employee's
// data, and the company-wide tools exist only for HR Admin and Super Admin. The assistant can read; it cannot change anything.
import { DateTime } from "luxon";
import { db } from "@/server/db";
import { getDashboard } from "@/server/dashboard";
import { listAnnouncements } from "@/server/announcements";
import { getHistory, getMonth, getMyToday, getTeamToday } from "@/server/hr/attendance";
import { getPolicy, listHolidays } from "@/server/hr/policy";
import { listExitCases } from "@/server/hr/exit";
import { leaveBalances, leaveBalancesFor, listMyLeave, listTeamLeave, whoIsAway } from "@/server/hr/leave";
import { searchEmployees } from "@/server/hr/employees";
import { listJobs } from "@/server/hiring/jobs";
import { getPipelineOverview } from "@/server/hiring/pipeline";
import { listAllTasks, listMyTasks } from "@/server/work-tasks";
import type { RoleName } from "@/lib/roles";
import { Forbidden } from "@/server/guard";

export type Actor = { id: string; role: RoleName; name: string };
export type ToolOut = { summary: string; data?: unknown };
export type Tool = {
  name: string;
  description: string;
  /** Names of the arguments it takes, with a hint. */
  args?: Record<string, string>;
  /** Only HR Admin and Super Admin may use it. */
  admin: boolean;
  run: (args: Record<string, unknown>, actor: Actor) => Promise<ToolOut>;
};

const str = (v: unknown, max = 80) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const list = (items: string[], none: string) => (items.length ? items.join("; ") : none);
const n = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
const ym = (tz: string) => DateTime.now().setZone(tz).toFormat("yyyy-MM");

const tools: Tool[] = [
  {
    name: "my_profile", admin: false,
    description: "The signed-in person's own profile: name, role, job title, department, manager and status.",
    async run(_a, actor) {
      const e = await db.employee.findUnique({ where: { userId: actor.id }, select: { title: true, status: true, department: { select: { name: true } }, manager: { select: { user: { select: { name: true } } } } } });
      const data = { name: actor.name, role: actor.role, title: e?.title ?? null, department: e?.department?.name ?? null, manager: e?.manager?.user.name ?? null, status: e?.status ?? null };
      return { summary: `You are ${actor.name}${data.title ? `, ${data.title}` : ""}${data.department ? ` in ${data.department}` : ""}${data.manager ? `. Your manager is ${data.manager}` : ""}. Account type: ${actor.role === "SUPER_ADMIN" ? "Super Admin" : actor.role === "ADMIN" ? "HR Admin" : "Employee"}.`, data };
    },
  },
  {
    name: "my_attendance", admin: false,
    description: "The signed-in person's own attendance: today's check-in and check-out, and this month's totals (present, late, absent, leave days, hours).",
    async run() {
      const policy = await getPolicy();
      const [today, month] = await Promise.all([getMyToday(), getMonth("me", ym(policy.timezone))]);
      const t = today.checkedInAt ? `Today you checked in at ${DateTime.fromISO(today.checkedInAt).setZone(policy.timezone).toFormat("h:mm a")}${today.late ? " (late)" : ""}${today.checkedOutAt ? ` and out at ${DateTime.fromISO(today.checkedOutAt).setZone(policy.timezone).toFormat("h:mm a")}` : ", not checked out yet"}.` : today.workingDay ? "You have not checked in today." : "Today is not a working day.";
      const s = month.summary;
      return { summary: `${t} This month: ${n(s.presentDays, "day")} present (${s.lateDays} late), ${n(s.absentDays, "absent day")}, ${n(s.leaveDays, "leave day")}, ${s.hours} hours worked. Work starts at ${policy.workStart} with ${policy.graceMinutes} minutes of grace.`, data: { today, month: s } };
    },
  },
  {
    name: "my_leave", admin: false,
    description: "The signed-in person's own leave balances for this year and their leave requests with their status.",
    async run() {
      const [bal, reqs] = await Promise.all([leaveBalances(), listMyLeave()]);
      const b = bal.map((x) => `${x.name}: ${x.limited ? `${x.remaining} of ${x.allowance} days left` : `${x.used} days taken (no limit)`}`);
      const r = reqs.slice(0, 6).map((x) => `${x.type} ${x.start} to ${x.end} (${x.days} ${x.days === 1 ? "day" : "days"}) is ${x.state.toLowerCase()}`);
      return { summary: `Leave balances: ${list(b, "none set")}. Your latest requests: ${list(r, "none")}.`, data: { balances: bal, requests: reqs.slice(0, 10) } };
    },
  },
  {
    name: "my_tasks", admin: false,
    description: "The signed-in person's own tasks: waiting for an answer, in progress, in review, overdue.",
    async run() {
      const t = await listMyTasks();
      const line = (x: { title: string; dueOn: string | null; assigner: { name: string } }) => `${x.title}${x.dueOn ? ` (due ${x.dueOn})` : ""} from ${x.assigner.name}`;
      const parts = [
        t.toAnswer.length ? `Waiting for your answer: ${t.toAnswer.map(line).join("; ")}` : "",
        t.active.length ? `In progress: ${t.active.map(line).join("; ")}` : "",
        t.inReview.length ? `Sent for review: ${t.inReview.map(line).join("; ")}` : "",
      ].filter(Boolean);
      return { summary: parts.length ? `${parts.join(". ")}. ${n(t.stats.overdue, "task")} overdue.` : "You have no open tasks.", data: { toAnswer: t.toAnswer.length, active: t.active.length, inReview: t.inReview.length, stats: t.stats } };
    },
  },
  {
    name: "company_info", admin: false,
    description: "Company-wide public information: working hours and grace period, weekend days, upcoming public holidays, and the latest announcements.",
    async run() {
      const [policy, holidays, ann] = await Promise.all([getPolicy(), listHolidays(), listAnnouncements(5)]);
      const today = DateTime.now().setZone(policy.timezone).toISODate()!;
      const next = holidays.filter((h) => h.date >= today).slice(0, 4);
      const names = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
      return {
        summary: `Work starts at ${policy.workStart}, with ${policy.graceMinutes} minutes of grace; a standard day is ${policy.standardHours} hours; weekend: ${policy.weekendDays.map((d) => names[d]).join(" and ")}. Next holidays: ${list(next.map((h) => `${h.name} on ${h.date}`), "none listed")}. Latest announcements: ${list(ann.published.slice(0, 3).map((a) => a.title), "none")}.`,
        data: { policy, holidays: next, announcements: ann.published.slice(0, 3).map((a) => ({ title: a.title, at: a.at })) },
      };
    },
  },
  // ---- HR Admin and Super Admin ----
  {
    name: "company_overview", admin: true,
    description: "Today across the company: headcount, who is present, late, on leave, pending leave requests, hiring, departments and recent activity.",
    async run(_a, actor) {
      const d = await getDashboard(actor.id);
      return {
        summary: `${d.todayLabel}: ${d.headcount} people; ${d.present} present, ${d.late} late, ${n(d.onLeave.length, "person", "people")} on leave${d.onLeave.length ? ` (${d.onLeave.map((l) => l.name).join(", ")})` : ""}; ${n(d.pendingCount, "leave request")} waiting for a decision; ${d.onNotice} on notice. Open roles: ${list(d.jobs.map((j) => `${j.title} (${j.applicants} applied)`), "none")}. Teams: ${list(d.departments.map((x) => `${x.name} ${x.count}`), "none yet")}.`,
        data: { headcount: d.headcount, present: d.present, late: d.late, onLeave: d.onLeave.map((l) => l.name), pending: d.pendingCount, onNotice: d.onNotice, departments: d.departments, jobs: d.jobs },
      };
    },
  },
  {
    name: "find_employee", admin: true, args: { q: "part of a name, job title, email or department" },
    description: "Search the people directory. Returns name, job title, department, manager and status.",
    async run(a) {
      const r = await searchEmployees({ q: str(a.q) });
      const rows = r.rows.slice(0, 10).map((e) => ({ name: e.name, title: e.title, department: e.department, manager: e.manager, status: e.status, active: e.active, id: e.id }));
      return { summary: rows.length ? `${r.matched} match${r.matched === 1 ? "" : "es"}: ${rows.map((e) => `${e.name}, ${e.title}${e.department ? ` in ${e.department}` : ""}${e.manager ? `, reports to ${e.manager}` : ""}`).join("; ")}.` : "Nobody matches that.", data: rows };
    },
  },
  {
    name: "employee_report", admin: true, args: { q: "the person's name" },
    description: "One person in detail: profile, the last 30 days of attendance and their leave balances.",
    async run(a) {
      const r = await searchEmployees({ q: str(a.q) });
      const e = r.rows[0];
      if (!e) return { summary: "I could not find that person." };
      const [hist, bal] = await Promise.all([getHistory(e.id, 30), leaveBalancesFor(e.id)]);
      const c = (s: string) => hist.filter((h) => h.status === s).length;
      const hours = Math.round(hist.reduce((x, h) => x + h.hours, 0) * 10) / 10;
      const b = bal.map((x) => `${x.name} ${x.limited ? `${x.remaining}/${x.allowance} left` : `${x.used} taken`}`);
      return {
        summary: `${e.name}, ${e.title}${e.department ? ` in ${e.department}` : ""}${e.manager ? `, reports to ${e.manager}` : ""}. Last 30 days: ${c("on_time")} on time, ${c("late")} late, ${c("absent")} absent, ${c("on_leave")} on leave, ${hours} hours. Leave: ${list(b, "none set")}.${r.matched > 1 ? ` (${r.matched} people matched; this is the first.)` : ""}`,
        data: { person: { name: e.name, title: e.title, department: e.department, manager: e.manager, status: e.status }, last30Days: { onTime: c("on_time"), late: c("late"), absent: c("absent"), onLeave: c("on_leave"), hours }, leave: bal },
      };
    },
  },
  {
    name: "team_attendance", admin: true, args: { date: "YYYY-MM-DD, optional, default today" },
    description: "Everyone's attendance for one day: who is on time, late, absent or on leave.",
    async run(a) {
      const date = /^\d{4}-\d{2}-\d{2}$/.test(str(a.date, 10)) ? str(a.date, 10) : undefined;
      const team = await getTeamToday(date);
      const by = (s: string) => team.filter((t) => t.status === s).map((t) => t.name);
      const [late, absent, leave] = [by("late"), by("absent"), by("on_leave")];
      const onTime = team.filter((t) => t.status === "on_time").length;
      const waiting = team.length - onTime - late.length - absent.length - leave.length; // not checked in yet, or not a working day
      return { summary: `${date ?? "Today"}: ${team.length} people. ${onTime + late.length} checked in (${late.length} late${late.length ? `: ${late.join(", ")}` : ""}). Absent: ${list(absent, "nobody")}. On leave: ${list(leave, "nobody")}.${waiting > 0 ? ` ${waiting} not checked in yet or not working today.` : ""}`, data: { date: date ?? "today", total: team.length, onTime, late, absent, onLeave: leave, notCheckedInYet: waiting } };
    },
  },
  {
    name: "leave_requests", admin: true,
    description: "Leave requests waiting for a decision, recent decisions, and who is away in the next two weeks.",
    async run() {
      const [all, away] = await Promise.all([listTeamLeave(), whoIsAway(14)]);
      const pending = all.filter((r) => r.state === "PENDING");
      const recent = all.filter((r) => r.state !== "PENDING").slice(0, 5);
      const days = away.filter((d) => d.people.length).slice(0, 6).map((d) => `${d.date}: ${d.people.join(", ")}`);
      return {
        summary: `${n(pending.length, "request")} waiting: ${list(pending.slice(0, 8).map((r) => `${r.name}, ${r.type}, ${r.start} to ${r.end} (${r.days} ${r.days === 1 ? "day" : "days"})`), "none")}. Away soon: ${list(days, "nobody")}.`,
        data: { pending: pending.map((r) => ({ name: r.name, type: r.type, start: r.start, end: r.end, days: r.days })), recent: recent.map((r) => ({ name: r.name, type: r.type, state: r.state })), away },
      };
    },
  },
  {
    name: "tasks_overview", admin: true,
    description: "Company-wide task monitor: counts of in-progress, waiting for review, overdue and done tasks, and the busiest people.",
    async run() {
      const { stats, tasks } = await listAllTasks({});
      const overdue = tasks.filter((t) => t.overdue).slice(0, 6).map((t) => `${t.title} (${t.assignee.name}, due ${t.dueOn})`);
      return {
        summary: `${stats.active} in progress, ${stats.awaitingReview} waiting for review, ${stats.overdue} overdue, ${stats.dueThisWeek} due this week, ${stats.doneThisMonth} done this month${stats.onTimeRate === null ? "" : ` (${stats.onTimeRate}% on time)`}. Overdue: ${list(overdue, "none")}.`,
        data: { stats: { ...stats, byPerson: stats.byPerson.slice(0, 10) }, overdue },
      };
    },
  },
  {
    name: "hiring_overview", admin: true,
    description: "Open jobs with applicant counts, the candidate pipeline by stage, candidates waiting a long time and upcoming interviews.",
    async run() {
      const [jobs, p] = await Promise.all([listJobs(), getPipelineOverview(null)]);
      const open = jobs.filter((j) => j.status === "OPEN");
      const stages = Object.entries(p.counts).map(([k, v]) => `${k.toLowerCase()} ${v}`).join(", ");
      const wait = p.attention.slice(0, 5).map((x) => `${x.name} for ${x.jobTitle} (${x.days} days in ${x.stage.toLowerCase()})`);
      const soon = p.upcoming.slice(0, 5).map((i) => `${i.name} for ${i.jobTitle} on ${i.scheduledAt.slice(0, 10)}`);
      return {
        summary: `${n(open.length, "open job")}: ${list(open.map((j) => `${j.title} (${j._count.applications} applied)`), "none")}. Candidates by stage: ${stages}. Waiting a long time: ${list(wait, "nobody")}. Interviews in the next 14 days: ${list(soon, "none")}.`,
        data: { jobs: jobs.map((j) => ({ title: j.title, status: j.status, applications: j._count.applications })), counts: p.counts, kpis: p.kpis, waiting: wait, interviews: soon },
      };
    },
  },
  {
    name: "exit_cases", admin: true,
    description: "Employees who are leaving: last working day, reason and how many handover tasks are done.",
    async run() {
      const rows = await listExitCases();
      const open = rows.filter((r) => r.state !== "DONE");
      return { summary: open.length ? `${n(open.length, "open exit case")}: ${open.map((r) => `${r.name} (last day ${r.lastWorkingDay}, ${r.done}/${r.total} handover tasks done${r.warning.warn ? ", handover is behind" : ""})`).join("; ")}.` : "There are no open exit cases.", data: rows.slice(0, 20) };
    },
  },
];

export const ALL_TOOLS = tools;

/**
 * The only way tools are run. An admin-only tool refuses anyone else here, in addition to the filtered tool list the model is
 * shown and to the permission check inside every server function it calls: three separate walls.
 */
export async function runTool(tool: Tool, args: Record<string, unknown>, actor: Actor): Promise<ToolOut> {
  if (tool.admin && actor.role !== "ADMIN" && actor.role !== "SUPER_ADMIN") throw new Forbidden("role");
  return tool.run(args, actor);
}

/** The tools this person may use. */
export const toolsFor = (role: RoleName): Tool[] => tools.filter((t) => !t.admin || role === "ADMIN" || role === "SUPER_ADMIN");

/** What a model is told about the tools it may call. */
export const toolCatalog = (role: RoleName) => toolsFor(role).map((t) => ({ name: t.name, description: t.description, ...(t.args ? { args: t.args } : {}) }));
