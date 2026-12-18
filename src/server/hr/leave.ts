// Leave: request, decide, cancel, balances, team view (Plan 6.2, FR-M4). Owner: Person A.
// The rules are pure and tested in src/lib/leave-rules.ts; this file connects them to the database.
import { summariseLeave } from "@/lib/leave-analytics";
import { DateTime } from "luxon";
import { z } from "zod";
import { localDate } from "@/lib/hr-policy";
import { balance, canSeeReason, checkDecision, checkRequest, isLimited, type LeaveState } from "@/lib/leave-rules";
import { rolesFor } from "@/lib/roles";
import { db } from "@/server/db";
import { emit } from "@/server/events";
import { Forbidden, requireRole } from "@/server/guard";
import { getHolidaySet, getPolicy } from "@/server/hr/policy";

export class LeaveError extends Error {}

const iso = (d: Date) => d.toISOString().slice(0, 10);
const asDate = (s: string) => new Date(`${s}T00:00:00Z`);

async function me(userId: string) {
  const e = await db.employee.findUnique({ where: { userId }, select: { id: true, manager: { select: { userId: true } } } });
  if (!e) throw new LeaveError("Your account is not linked to an employee record.");
  return e;
}

const Input = z.object({
  typeId: z.string().min(1, "Choose a leave type"),
  startDate: z.string(),
  endDate: z.string(),
  reason: z.string().trim().max(500, "Keep the reason under 500 characters").optional(),
});

export async function requestLeave(raw: z.input<typeof Input>): Promise<{ id: string; days: number }> {
  const actor = await requireRole(...rolesFor("leave.request"));
  const v = Input.safeParse(raw);
  if (!v.success) throw new LeaveError(v.error.issues[0]?.message ?? "Check the form.");
  const emp = await me(actor.id);
  const type = await db.leaveType.findUnique({ where: { id: v.data.typeId } });
  if (!type) throw new LeaveError("Choose a leave type.");

  const [policy, holidays] = await Promise.all([getPolicy(), getHolidaySet()]);
  const year = Number(v.data.startDate.slice(0, 4));
  const [approved, others] = await Promise.all([
    db.leaveRequest.findMany({ where: { employeeId: emp.id, typeId: type.id, state: "APPROVED", endDate: { gte: asDate(`${year}-01-01`) }, startDate: { lte: asDate(`${year}-12-31`) } } }),
    db.leaveRequest.findMany({ where: { employeeId: emp.id }, select: { startDate: true, endDate: true, state: true } }),
  ]);
  const check = checkRequest({
    range: { start: v.data.startDate, end: v.data.endDate },
    today: localDate(new Date(), policy),
    policy, holidays,
    annualDays: type.annualDays,
    approvedThisYear: approved.map((r) => ({ start: iso(r.startDate), end: iso(r.endDate) })),
    others: others.map((o) => ({ range: { start: iso(o.startDate), end: iso(o.endDate) }, state: o.state as LeaveState })),
  });
  if (check.error) throw new LeaveError(check.error);

  const row = await db.leaveRequest.create({
    data: { employeeId: emp.id, typeId: type.id, startDate: asDate(v.data.startDate), endDate: asDate(v.data.endDate), days: check.days, reason: v.data.reason || null },
  });
  await emit(actor.id, "leave.requested", "LeaveRequest", row.id, { days: check.days, type: type.name });
  return { id: row.id, days: check.days };
}

export async function cancelLeave(id: string): Promise<void> {
  const actor = await requireRole(...rolesFor("leave.request"));
  const emp = await me(actor.id);
  const r = await db.leaveRequest.findUnique({ where: { id } });
  if (!r || r.employeeId !== emp.id) throw new Forbidden("not yours");
  if (r.state !== "PENDING") throw new LeaveError("Only a request that is still waiting can be cancelled.");
  await db.leaveRequest.update({ where: { id }, data: { state: "CANCELLED" } });
  await emit(actor.id, "leave.cancelled", "LeaveRequest", id);
}

export async function decideLeave(id: string, decision: "APPROVED" | "REJECTED", note?: string): Promise<void> {
  const actor = await requireRole(...rolesFor("leave.decide"));
  const r = await db.leaveRequest.findUnique({
    where: { id },
    include: { employee: { select: { userId: true, manager: { select: { userId: true } } } } },
  });
  if (!r) throw new LeaveError("That request was not found.");
  const err = checkDecision({
    actorUserId: actor.id, actorRole: actor.role, requesterUserId: r.employee.userId,
    requesterManagerUserId: r.employee.manager?.userId ?? null, state: r.state as LeaveState,
  });
  if (err) throw new LeaveError(err);
  if (decision === "REJECTED" && !note?.trim()) throw new LeaveError("Add a short note so the person knows why.");
  // Only the call that flips PENDING wins, so two people deciding at once cannot both succeed.
  const done = await db.leaveRequest.updateMany({
    where: { id, state: "PENDING" },
    data: { state: decision, decidedById: actor.id, decidedAt: new Date(), decisionNote: note?.trim() || null },
  });
  if (done.count !== 1) throw new LeaveError("This request has already been decided.");
  await emit(actor.id, "leave.decided", "LeaveRequest", id, { decision });
}

export type TypeBalance = { typeId: string; name: string; paid: boolean; limited: boolean; allowance: number; used: number; remaining: number };

/** Balances for the signed-in person (or, for Admin/Manager, someone they may see) for a calendar year. */
export async function leaveBalances(year = new Date().getUTCFullYear()): Promise<TypeBalance[]> {
  const actor = await requireRole(...rolesFor("leave.request"));
  const emp = await me(actor.id);
  const [types, approved, policy, holidays] = await Promise.all([
    db.leaveType.findMany({ orderBy: { name: "asc" } }),
    db.leaveRequest.findMany({ where: { employeeId: emp.id, state: "APPROVED" } }),
    getPolicy(),
    getHolidaySet(),
  ]);
  return types.map((t) => {
    const b = balance(t.annualDays, approved.filter((r) => r.typeId === t.id).map((r) => ({ start: iso(r.startDate), end: iso(r.endDate) })), year, policy, holidays);
    return { typeId: t.id, name: t.name, paid: t.paid, limited: isLimited(t.annualDays), ...b };
  });
}

/** Balances for another person (FR-M2-05): their manager, an admin or owner, or the person themselves. */
export async function leaveBalancesFor(employeeId: string, year = new Date().getUTCFullYear()): Promise<TypeBalance[]> {
  const actor = await requireRole();
  const target = await db.employee.findUnique({ where: { id: employeeId }, select: { id: true, userId: true, manager: { select: { userId: true } } } });
  if (!target) throw new LeaveError("That person was not found.");
  if (!canSeeReason({ viewerUserId: actor.id, viewerRole: actor.role, requesterUserId: target.userId, requesterManagerUserId: target.manager?.userId ?? null })) throw new Forbidden("not allowed");
  const [types, approved, policy, holidays] = await Promise.all([
    db.leaveType.findMany({ orderBy: { name: "asc" } }),
    db.leaveRequest.findMany({ where: { employeeId, state: "APPROVED" } }),
    getPolicy(),
    getHolidaySet(),
  ]);
  return types.map((t) => {
    const b = balance(t.annualDays, approved.filter((r) => r.typeId === t.id).map((r) => ({ start: iso(r.startDate), end: iso(r.endDate) })), year, policy, holidays);
    return { typeId: t.id, name: t.name, paid: t.paid, limited: isLimited(t.annualDays), ...b };
  });
}

export type LeaveLine = { id: string; type: string; start: string; end: string; days: number; state: LeaveState; reason: string | null; note: string | null; createdAt: string };

export async function listMyLeave(): Promise<LeaveLine[]> {
  const actor = await requireRole(...rolesFor("leave.request"));
  const emp = await me(actor.id);
  const rows = await db.leaveRequest.findMany({ where: { employeeId: emp.id }, include: { type: { select: { name: true } } }, orderBy: { startDate: "desc" } });
  return rows.map((r) => ({ id: r.id, type: r.type.name, start: iso(r.startDate), end: iso(r.endDate), days: r.days, state: r.state as LeaveState, reason: r.reason, note: r.decisionNote, createdAt: r.createdAt.toISOString() }));
}

export async function listLeaveTypes() {
  await requireRole();
  return db.leaveType.findMany({ orderBy: { name: "asc" } });
}

export type TeamRow = LeaveLine & { employeeId: string; name: string; canDecide: boolean };

/** Pending first, then recent. Managers see their direct reports, Admin and Owner see everyone. Reason is shown only where FR-M4-07 allows. */
export async function listTeamLeave(): Promise<TeamRow[]> {
  const actor = await requireRole(...rolesFor("leave.decide"));
  const since = DateTime.now().minus({ days: 60 }).toJSDate();
  const rows = await db.leaveRequest.findMany({
    where: { OR: [{ state: "PENDING" }, { endDate: { gte: since } }] },
    include: { type: { select: { name: true } }, employee: { select: { id: true, userId: true, user: { select: { name: true } }, manager: { select: { userId: true } } } } },
  });
  const out = rows.map((r) => {
    const mgr = r.employee.manager?.userId ?? null;
    const see = canSeeReason({ viewerUserId: actor.id, viewerRole: actor.role, requesterUserId: r.employee.userId, requesterManagerUserId: mgr });
    return {
      id: r.id, employeeId: r.employee.id, name: r.employee.user.name, type: r.type.name,
      start: iso(r.startDate), end: iso(r.endDate), days: r.days, state: r.state as LeaveState,
      reason: see ? r.reason : null, note: see ? r.decisionNote : null, createdAt: r.createdAt.toISOString(),
      canDecide: r.state === "PENDING" && r.employee.userId !== actor.id,
    };
  });
  return out.sort((a, b) => (a.state === "PENDING" ? 0 : 1) - (b.state === "PENDING" ? 0 : 1) || (a.state === "PENDING" ? a.start.localeCompare(b.start) : b.start.localeCompare(a.start)));
}

export type AwayDay = { date: string; people: string[] };

/** Who is away on each of the next `days` days (approved leave only; names, never reasons or types). Weekends and holidays are skipped. */
export async function whoIsAway(days = 14): Promise<AwayDay[]> {
  await requireRole(...rolesFor("leave.decide"));
  const [policy, holidays] = await Promise.all([getPolicy(), getHolidaySet()]);
  const from = DateTime.now().setZone(policy.timezone).startOf("day");
  const to = from.plus({ days: days - 1 });
  const rows = await db.leaveRequest.findMany({
    where: { state: "APPROVED", endDate: { gte: asDate(from.toISODate()!) }, startDate: { lte: asDate(to.toISODate()!) } },
    include: { employee: { select: { user: { select: { name: true } } } } },
  });
  const out: AwayDay[] = [];
  for (let i = 0; i < days; i++) {
    const d = from.plus({ days: i });
    const date = d.toISODate()!;
    if (policy.weekendDays.includes(d.weekday % 7) || holidays.has(date)) continue;
    const people = rows.filter((r) => iso(r.startDate) <= date && iso(r.endDate) >= date).map((r) => r.employee.user.name);
    out.push({ date, people });
  }
  return out;
}

/** Leave type allowance edits (Admin). Defaults are editable, not legal statements (FR-M4-01). */
export async function updateLeaveType(id: string, annualDays: number): Promise<void> {
  const actor = await requireRole(...rolesFor("settings.edit"));
  if (!Number.isInteger(annualDays) || annualDays < 0 || annualDays > 365) throw new LeaveError("Use a whole number from 0 to 365.");
  await db.leaveType.update({ where: { id }, data: { annualDays } });
  await emit(actor.id, "settings.updated", "LeaveType", id, { annualDays });
}

/** Team leave analytics for the year (issue #36). Admin and Owner only; names and counts, never reasons. */
export async function getLeaveAnalytics(year?: number) {
  await requireRole(...rolesFor("leave.decide"));
  const policy = await getPolicy();
  const today = DateTime.now().setZone(policy.timezone).toISODate()!;
  const y = year ?? Number(today.slice(0, 4));
  const rows = await db.leaveRequest.findMany({
    where: { OR: [{ startDate: { gte: asDate(`${y}-01-01`), lte: asDate(`${y}-12-31`) } }, { state: "PENDING" }, { startDate: { lte: asDate(today) }, endDate: { gte: asDate(today) } }] },
    select: {
      employeeId: true, startDate: true, endDate: true, days: true, state: true, createdAt: true, decidedAt: true,
      type: { select: { name: true } },
      employee: { select: { department: { select: { name: true } }, user: { select: { name: true } } } },
    },
  });
  return summariseLeave(rows.map((r) => ({
    employeeId: r.employeeId, name: r.employee.user.name, department: r.employee.department?.name ?? null, type: r.type.name,
    start: iso(r.startDate), end: iso(r.endDate), days: r.days, state: r.state as LeaveState,
    createdAt: r.createdAt.toISOString(), decidedAt: r.decidedAt?.toISOString() ?? null,
  })), today, y);
}
