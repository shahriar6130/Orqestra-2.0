// Check-in, check-out and attendance reads (Plan 6.2, FR-M3). Owner: Person A.
// The rules are in attendance-core.ts; this file connects them to the database.
import { DateTime } from "luxon";
import { dayStatus, hoursWorked, localDate, type DayStatus } from "@/lib/hr-policy";
import { summariseMonth } from "@/lib/attendance-summary";
import { rolesFor } from "@/lib/roles";
import { db } from "@/server/db";
import { emit } from "@/server/events";
import { requireRole, Forbidden } from "@/server/guard";
import { AttendanceError, performCheckIn, performCheckOut, type AttendanceStore, type Row } from "@/server/hr/attendance-core";
import { getHolidaySet, getPolicy } from "@/server/hr/policy";

const asDate = (iso: string) => new Date(`${iso}T00:00:00Z`);
const toRow = (r: { employeeId: string; workDate: Date; checkInAt: Date | null; checkOutAt: Date | null; late: boolean }): Row => ({
  employeeId: r.employeeId,
  workDate: r.workDate.toISOString().slice(0, 10),
  checkInAt: r.checkInAt,
  checkOutAt: r.checkOutAt,
  late: r.late,
});

async function dbStore(): Promise<AttendanceStore> {
  const [policy, holidays] = await Promise.all([getPolicy(), getHolidaySet()]);
  return {
    policy,
    holidays,
    find: async (employeeId, workDate) => {
      const r = await db.attendance.findUnique({ where: { employeeId_workDate: { employeeId, workDate: asDate(workDate) } } });
      return r ? toRow(r) : null;
    },
    // The unique (employeeId, workDate) index makes a double click safe: the second call finds the first row.
    upsert: async (row) => {
      const r = await db.attendance.upsert({
        where: { employeeId_workDate: { employeeId: row.employeeId, workDate: asDate(row.workDate) } },
        update: {},
        create: { employeeId: row.employeeId, workDate: asDate(row.workDate), checkInAt: row.checkInAt, late: row.late },
      });
      return toRow(r);
    },
    setCheckOut: async (employeeId, workDate, at) =>
      toRow(await db.attendance.update({ where: { employeeId_workDate: { employeeId, workDate: asDate(workDate) } }, data: { checkOutAt: at } })),
  };
}

async function myEmployeeId(userId: string): Promise<string> {
  const e = await db.employee.findUnique({ where: { userId }, select: { id: true } });
  if (!e) throw new AttendanceError("Your account is not linked to an employee record.");
  return e.id;
}

export type CheckResult = { ok: true; late: boolean; at: string; already?: boolean } | { ok: false; error: string };

export async function checkIn(): Promise<CheckResult> {
  const actor = await requireRole(...rolesFor("attendance.check_in"));
  try {
    const employeeId = await myEmployeeId(actor.id);
    const { row, created } = await performCheckIn(await dbStore(), employeeId, new Date());
    if (created) await emit(actor.id, "attendance.checked_in", "Attendance", `${employeeId}:${row.workDate}`, { late: row.late });
    return { ok: true, late: row.late, at: row.checkInAt!.toISOString(), already: !created };
  } catch (e) {
    if (e instanceof AttendanceError) return { ok: false, error: e.message };
    throw e;
  }
}

export async function checkOut(): Promise<CheckResult> {
  const actor = await requireRole(...rolesFor("attendance.check_in"));
  try {
    const employeeId = await myEmployeeId(actor.id);
    const row = await performCheckOut(await dbStore(), employeeId, new Date());
    await emit(actor.id, "attendance.checked_out", "Attendance", `${employeeId}:${row.workDate}`);
    return { ok: true, late: row.late, at: row.checkOutAt!.toISOString() };
  } catch (e) {
    if (e instanceof AttendanceError) return { ok: false, error: e.message };
    throw e;
  }
}

export type TodayState = { checkedInAt: string | null; checkedOutAt: string | null; late: boolean; date: string; workingDay: boolean };

export async function getMyToday(): Promise<TodayState> {
  const actor = await requireRole();
  const [policy, holidays] = await Promise.all([getPolicy(), getHolidaySet()]);
  const date = localDate(new Date(), policy);
  const emp = await db.employee.findUnique({ where: { userId: actor.id }, select: { id: true } });
  const row = emp ? await db.attendance.findUnique({ where: { employeeId_workDate: { employeeId: emp.id, workDate: asDate(date) } } }) : null;
  const wd = DateTime.fromISO(date, { zone: policy.timezone }).weekday % 7;
  return {
    date,
    workingDay: !policy.weekendDays.includes(wd) && !holidays.has(date),
    checkedInAt: row?.checkInAt?.toISOString() ?? null,
    checkedOutAt: row?.checkOutAt?.toISOString() ?? null,
    late: row?.late ?? false,
  };
}

export type DayLine = { date: string; status: DayStatus; checkIn: string | null; checkOut: string | null; hours: number };

async function linesFor(employeeId: string, dates: string[]): Promise<DayLine[]> {
  const [policy, holidays] = await Promise.all([getPolicy(), getHolidaySet()]);
  const now = new Date();
  if (dates.length === 0) return [];
  const sorted = [...dates].sort();
  const [rows, leaves] = await Promise.all([
    db.attendance.findMany({ where: { employeeId, workDate: { gte: asDate(sorted[0]), lte: asDate(sorted[sorted.length - 1]) } } }),
    db.leaveRequest.findMany({ where: { employeeId, state: "APPROVED" } }),
  ]);
  const byDate = new Map(rows.map((r) => [r.workDate.toISOString().slice(0, 10), r]));
  return dates.map((date) => {
    const r = byDate.get(date) ?? null;
    const onLeave = leaves.some((l) => l.startDate.toISOString().slice(0, 10) <= date && l.endDate.toISOString().slice(0, 10) >= date);
    return {
      date,
      status: dayStatus({ date, now, policy, holidays, row: r ? { checkInAt: r.checkInAt, late: r.late } : null, onLeave }),
      checkIn: r?.checkInAt?.toISOString() ?? null,
      checkOut: r?.checkOutAt?.toISOString() ?? null,
      hours: r?.checkInAt ? hoursWorked(r.checkInAt, r.checkOutAt) : 0,
    };
  });
}

/** The last `days` calendar days for one employee, newest first. Own history, or a manager's or admin's view of someone. */
export async function getHistory(employeeId: string | "me", days = 30): Promise<DayLine[]> {
  const actor = await requireRole();
  const id = employeeId === "me" ? await myEmployeeId(actor.id) : employeeId;
  await assertCanView(actor, id);
  const policy = await getPolicy();
  const today = DateTime.fromJSDate(new Date(), { zone: policy.timezone }).startOf("day");
  return linesFor(id, Array.from({ length: days }, (_, i) => today.minus({ days: i }).toISODate()!));
}

/** Every day of one month ("YYYY-MM", newest first) with its totals (FR-M3-06). */
export async function getMonth(employeeId: string | "me", ym: string) {
  const actor = await requireRole();
  const id = employeeId === "me" ? await myEmployeeId(actor.id) : employeeId;
  await assertCanView(actor, id);
  const first = DateTime.fromISO(`${ym}-01`);
  // Days after today are left out: nothing has happened on them yet.
  const today = localDate(new Date(), await getPolicy());
  const dates = Array.from({ length: first.daysInMonth! }, (_, i) => first.plus({ days: i }).toISODate()!).filter((d) => d <= today).reverse();
  const lines = await linesFor(id, dates);
  return { lines, summary: summariseMonth(lines) };
}

async function assertCanView(actor: { id: string; role: string }, employeeId: string) {
  const me = await db.employee.findUnique({ where: { userId: actor.id }, select: { id: true } });
  if (me?.id === employeeId) return;
  if (actor.role === "SUPER_ADMIN" || actor.role === "ADMIN") return;
  throw new Forbidden("not your report");
}

export type TeamLine = { employeeId: string; name: string; email: string; department: string; title: string; status: DayStatus; checkIn: string | null; checkOut: string | null; hours: number };

/** Today for everyone the viewer may see: all staff for Owner/Admin, the reporting tree for a Manager. */
export async function getTeamToday(dateIso?: string): Promise<TeamLine[]> {
  await requireRole(...rolesFor("attendance.view_team"));
  const now = new Date();
  const policyAsked = getPolicy();
  const date = dateIso && /^\d{4}-\d{2}-\d{2}$/.test(dateIso) ? dateIso : localDate(now, await policyAsked);
  // All five questions at once (the date is known by now), not one after another.
  const [policy, holidays, all, rows, leaves] = await Promise.all([
    policyAsked,
    getHolidaySet(),
    db.employee.findMany({
      where: { status: { not: "EXITED" } },
      select: { id: true, managerId: true, title: true, department: { select: { name: true } }, user: { select: { name: true, email: true } } },
      orderBy: { user: { name: "asc" } },
    }),
    db.attendance.findMany({ where: { workDate: asDate(date) } }),
    db.leaveRequest.findMany({ where: { state: "APPROVED", startDate: { lte: asDate(date) }, endDate: { gte: asDate(date) } }, select: { employeeId: true } }),
  ]);
  const byEmp = new Map(rows.map((r) => [r.employeeId, r]));
  const onLeave = new Set(leaves.map((l) => l.employeeId));
  return all.map((e) => {
    const r = byEmp.get(e.id) ?? null;
    return {
      employeeId: e.id,
      name: e.user.name,
      email: e.user.email,
      department: e.department?.name ?? "",
      title: e.title,
      status: dayStatus({ date, now, policy, holidays, row: r ? { checkInAt: r.checkInAt, late: r.late } : null, onLeave: onLeave.has(e.id) }),
      checkIn: r?.checkInAt?.toISOString() ?? null,
      checkOut: r?.checkOutAt?.toISOString() ?? null,
      hours: r?.checkInAt ? hoursWorked(r.checkInAt, r.checkOutAt) : 0,
    };
  });
}
