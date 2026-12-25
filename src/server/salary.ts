// Salary and payroll. A person sees only their own pay; HR Admin and Super Admin see everyone's and run payroll.
// HR proposes a change for an employee and the Super Admin approves it; the Super Admin sets anyone's directly. A payroll run is
// prepared by HR from the approved packages and the month's attendance and leave, approved by the Super Admin, then marked paid.
// Every function starts with requireRole. Events carry ids only, never amounts, because the logbook is wider than the pay data.
import { DateTime } from "luxon";
import { Prisma } from "@prisma/client";
import { isMonth } from "@/lib/attendance-summary";
import { fmtMonth, todayIn } from "@/lib/format";
import { can, rolesFor, type RoleName } from "@/lib/roles";
import {
  ADJUSTMENT_KINDS, advanceInstallment, canDecideAdvance, canDecideRevision, canProposeRevision, checkAccount, checkAdjustment, checkAdvanceRequest, checkPackage, computeSlip, currentRevision,
  grossOf, incrementPercent, maskAccount, monthAttendance, netOf, payrollTransition, type Adjustment, type AccountMethod, type Line, type PayrollAction, type RevisionKind,
} from "@/lib/salary";
import { db } from "@/server/db";
import { emit } from "@/server/events";
import { Forbidden, requireRole } from "@/server/guard";
import { getHolidaySet, getPolicy } from "@/server/hr/policy";

export class SalaryError extends Error {}

const ymd = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);
const iso = (d: Date | null) => (d ? d.toISOString() : null);
const lines = (j: unknown): Line[] => (Array.isArray(j) ? j.filter((x): x is Line => typeof x?.name === "string" && Number.isInteger(x?.amount)) : []);
const adjustmentsOf = (j: unknown): Adjustment[] => (Array.isArray(j) ? j.filter((x): x is Adjustment => typeof x?.label === "string" && Number.isInteger(x?.amount) && (ADJUSTMENT_KINDS as readonly string[]).includes(x?.kind)) : []);
const strings = (j: unknown): string[] => (Array.isArray(j) ? j.filter((x): x is string => typeof x === "string") : []);
const asJson = (v: unknown) => v as Prisma.InputJsonValue;

/** A short note in the person's inbox, from the person who acted. Best effort: a failed note never blocks the action. */
async function notify(senderId: string, recipientIds: string[], subject: string, body: string): Promise<void> {
  try {
    for (const to of recipientIds) {
      if (to === senderId) continue;
      const created = await db.mail.create({ data: { threadId: "pending", senderId, subject, body: body.slice(0, 2000), recipients: { create: [{ userId: to, kind: "TO" as const }] } }, select: { id: true } });
      await db.mail.update({ where: { id: created.id }, data: { threadId: created.id } });
    }
  } catch { /* the change itself is saved; the note is a courtesy */ }
}

// ---------- views ----------

export type RevisionView = {
  id: string; effectiveFrom: string; basic: number; earnings: Line[]; deductions: Line[]; gross: number; net: number; kind: RevisionKind; reason: string | null;
  state: "PROPOSED" | "APPROVED" | "REJECTED"; proposedBy: string; decidedBy: string | null; decidedAt: string | null; decisionNote: string | null; createdAt: string; changePercent: number | null;
};
export type AccountView = { method: AccountMethod; bankName: string | null; branch: string | null; accountName: string; masked: string; verified: boolean; verifiedBy: string | null; verifiedAt: string | null; updatedAt: string };
export type AccountEdit = AccountView & { accountNumber: string };
export type AdvanceView = { id: string; amount: number; installments: number; repaid: number; perMonth: number; reason: string; state: string; createdAt: string; decidedBy: string | null; decidedAt: string | null; decisionNote: string | null };
export type PayslipRow = { id: string; month: string; monthLabel: string; gross: number; totalDeductions: number; net: number; runState: "DRAFT" | "APPROVED" | "PAID"; paidAt: string | null };
export type PersonHeader = { employeeId: string; userId: string; name: string; email: string; role: RoleName; title: string; department: string | null; startDate: string; endDate: string | null; status: string; manager: string | null };
export type Preview = { month: string; monthLabel: string; workingDays: number; employedDays: number; presentDays: number; paidLeaveDays: number; unpaidLeaveDays: number; absentDays: number; gross: number; unpaidCut: number; recurring: number; advance: number; net: number; atDate: string };

const revisionSelect = { id: true, effectiveFrom: true, basic: true, earnings: true, deductions: true, kind: true, reason: true, state: true, decidedAt: true, decisionNote: true, createdAt: true, proposedBy: { select: { name: true } }, decidedBy: { select: { name: true } } } as const;
type RevisionRow = Prisma.SalaryRevisionGetPayload<{ select: typeof revisionSelect }>;

function revisionViews(rows: RevisionRow[]): RevisionView[] {
  const sorted = [...rows].sort((a, b) => a.effectiveFrom.getTime() - b.effectiveFrom.getTime() || a.createdAt.getTime() - b.createdAt.getTime());
  let prevGross: number | null = null;
  const out: RevisionView[] = sorted.map((r) => {
    const pkg = { basic: r.basic, earnings: lines(r.earnings), deductions: lines(r.deductions) };
    const gross = grossOf(pkg);
    const v: RevisionView = {
      id: r.id, effectiveFrom: ymd(r.effectiveFrom)!, ...pkg, gross, net: netOf(pkg), kind: r.kind as RevisionKind, reason: r.reason, state: r.state, proposedBy: r.proposedBy.name,
      decidedBy: r.decidedBy?.name ?? null, decidedAt: iso(r.decidedAt), decisionNote: r.decisionNote, createdAt: r.createdAt.toISOString(), changePercent: prevGross === null ? null : incrementPercent(prevGross, gross),
    };
    if (r.state === "APPROVED") prevGross = gross;
    return v;
  });
  return out.reverse(); // newest first
}

const accountView = (a: { method: string; bankName: string | null; branch: string | null; accountName: string; accountNumber: string; verifiedAt: Date | null; verifiedBy: { name: string } | null; updatedAt: Date }): AccountView => ({
  method: a.method as AccountMethod, bankName: a.bankName, branch: a.branch, accountName: a.accountName, masked: maskAccount(a.accountNumber), verified: a.verifiedAt !== null, verifiedBy: a.verifiedBy?.name ?? null, verifiedAt: iso(a.verifiedAt), updatedAt: a.updatedAt.toISOString(),
});
const accountSelect = { method: true, bankName: true, branch: true, accountName: true, accountNumber: true, verifiedAt: true, updatedAt: true, verifiedBy: { select: { name: true } } } as const;

const advanceView = (a: { id: string; amount: number; installments: number; repaid: number; reason: string; state: string; createdAt: Date; decidedAt: Date | null; decisionNote: string | null; decidedBy: { name: string } | null }): AdvanceView => ({
  id: a.id, amount: a.amount, installments: a.installments, repaid: a.repaid, perMonth: advanceInstallment({ amount: a.amount, installments: a.installments, repaid: 0 }), reason: a.reason, state: a.state, createdAt: a.createdAt.toISOString(), decidedBy: a.decidedBy?.name ?? null, decidedAt: iso(a.decidedAt), decisionNote: a.decisionNote,
});
const advanceSelect = { id: true, amount: true, installments: true, repaid: true, reason: true, state: true, createdAt: true, decidedAt: true, decisionNote: true, decidedBy: { select: { name: true } } } as const;

const slipRow = (s: { id: string; gross: number; totalDeductions: number; net: number; run: { month: string; state: "DRAFT" | "APPROVED" | "PAID"; paidAt: Date | null } }): PayslipRow => ({
  id: s.id, month: s.run.month, monthLabel: fmtMonth(s.run.month), gross: s.gross, totalDeductions: s.totalDeductions, net: s.net, runState: s.run.state, paidAt: iso(s.run.paidAt),
});
const slipSelect = { id: true, gross: true, totalDeductions: true, net: true, run: { select: { month: true, state: true, paidAt: true } } } as const;

const headerSelect = { id: true, userId: true, title: true, startDate: true, endDate: true, status: true, user: { select: { name: true, email: true, role: true } }, department: { select: { name: true } }, manager: { select: { user: { select: { name: true } } } } } as const;
const headerOf = (e: Prisma.EmployeeGetPayload<{ select: typeof headerSelect }>): PersonHeader => ({
  employeeId: e.id, userId: e.userId, name: e.user.name, email: e.user.email, role: e.user.role as RoleName, title: e.title, department: e.department?.name ?? null, startDate: ymd(e.startDate)!, endDate: ymd(e.endDate), status: e.status, manager: e.manager?.user.name ?? null,
});

// ---------- one month of attendance and leave, for payslips and the "so far" preview ----------

type MonthEmployee = { id: string; startDate: Date; endDate: Date | null };
export async function monthFacts(month: string, employees: MonthEmployee[]) {
  const [policy, holidays] = await Promise.all([getPolicy(), getHolidaySet()]);
  const first = new Date(`${month}-01T00:00:00Z`);
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0));
  const ids = employees.map((e) => e.id);
  const [att, leave] = await Promise.all([
    db.attendance.findMany({ where: { employeeId: { in: ids }, workDate: { gte: first, lte: last }, checkInAt: { not: null } }, select: { employeeId: true, workDate: true } }),
    db.leaveRequest.findMany({ where: { employeeId: { in: ids }, state: "APPROVED", startDate: { lte: last }, endDate: { gte: first } }, select: { employeeId: true, startDate: true, endDate: true, type: { select: { paid: true } } } }),
  ]);
  const today = todayIn(policy.timezone);
  const result = new Map<string, ReturnType<typeof monthAttendance>>();
  for (const e of employees) {
    result.set(e.id, monthAttendance({
      month, policy, holidays, startDate: ymd(e.startDate)!, endDate: ymd(e.endDate), today,
      presentDates: att.filter((a) => a.employeeId === e.id).map((a) => ymd(a.workDate)!),
      leave: leave.filter((l) => l.employeeId === e.id).map((l) => ({ start: ymd(l.startDate)!, end: ymd(l.endDate)!, paid: l.type.paid })),
    }));
  }
  return { result, today, policy, lastDay: ymd(last)! };
}
const unpaidOf = (a: { absentDays: number; unpaidLeaveDays: number }) => a.absentDays + a.unpaidLeaveDays;

async function previewFor(emp: MonthEmployee, rev: { basic: number; earnings: unknown; deductions: unknown } | null, advance: { amount: number; installments: number; repaid: number } | null): Promise<Preview | null> {
  if (!rev) return null;
  const { policy } = { policy: await getPolicy() };
  const today = todayIn(policy.timezone);
  const month = today.slice(0, 7);
  const { result } = await monthFacts(month, [emp]);
  const a = result.get(emp.id)!;
  const pkg = { basic: rev.basic, earnings: lines(rev.earnings), deductions: lines(rev.deductions) };
  const s = computeSlip({ revision: pkg, attendance: { workingDays: a.workingDays, employedDays: a.employedDays, unpaidDays: unpaidOf(a) }, adjustments: [], advanceInstallment: advance ? advanceInstallment(advance) : 0 });
  return { month, monthLabel: fmtMonth(month), workingDays: a.workingDays, employedDays: a.employedDays, presentDays: a.presentDays, paidLeaveDays: a.paidLeaveDays, unpaidLeaveDays: a.unpaidLeaveDays, absentDays: a.absentDays, gross: s.gross, unpaidCut: s.unpaidCut, recurring: s.recurring, advance: s.advance, net: s.net, atDate: today };
}

// ---------- reading: a person's own pay ----------

export type PersonSalary = {
  header: PersonHeader; today: string;
  current: RevisionView | null; upcoming: RevisionView | null; history: RevisionView[];
  payslips: PayslipRow[]; year: { year: string; gross: number; deductions: number; net: number; slips: number };
  account: AccountView | null; advances: AdvanceView[]; preview: Preview | null;
};

async function personSalary(employeeId: string, opts: { forAdmin: boolean }): Promise<PersonSalary | null> {
  const e = await db.employee.findUnique({ where: { id: employeeId }, select: headerSelect });
  if (!e) return null;
  const policy = await getPolicy();
  const today = todayIn(policy.timezone);
  const [revRows, slipRows, account, advanceRows] = await Promise.all([
    db.salaryRevision.findMany({ where: { employeeId, ...(opts.forAdmin ? {} : { state: "APPROVED" as const }) }, select: revisionSelect }),
    db.payslip.findMany({ where: { employeeId, ...(opts.forAdmin ? {} : { run: { state: "PAID" as const } }) }, select: slipSelect, orderBy: { run: { month: "desc" } }, take: 60 }),
    db.paymentAccount.findUnique({ where: { employeeId }, select: accountSelect }),
    db.salaryAdvance.findMany({ where: { employeeId }, select: advanceSelect, orderBy: { createdAt: "desc" } }),
  ]);
  const history = revisionViews(revRows);
  const live = currentRevision(history.map((r) => ({ ...r })), today);
  const upcoming = history.filter((r) => r.state === "APPROVED" && r.effectiveFrom > today).sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom))[0] ?? null;
  const year = today.slice(0, 4);
  const paid = slipRows.filter((s) => s.run.state === "PAID" && s.run.month.startsWith(year));
  const open = advanceRows.find((a) => a.state === "APPROVED" && a.repaid < a.amount) ?? null;
  const preview = await previewFor({ id: employeeId, startDate: e.startDate, endDate: e.endDate }, live, open);
  return {
    header: headerOf(e), today, current: live, upcoming, history, payslips: slipRows.map(slipRow),
    year: { year, gross: paid.reduce((s, x) => s + x.gross, 0), deductions: paid.reduce((s, x) => s + x.totalDeductions, 0), net: paid.reduce((s, x) => s + x.net, 0), slips: paid.length },
    account: account ? accountView(account) : null, advances: advanceRows.map(advanceView), preview,
  };
}

/** The signed-in person's own salary page. Null when they have no employee record. */
export async function getMySalary(): Promise<PersonSalary | null> {
  const me = await requireRole();
  const e = await db.employee.findUnique({ where: { userId: me.id }, select: { id: true } });
  if (!e) return null;
  return personSalary(e.id, { forAdmin: false });
}

/** The account number in full, only ever to its owner, for the edit form. */
export async function getMyAccountForEdit(): Promise<AccountEdit | null> {
  const me = await requireRole();
  const e = await db.employee.findUnique({ where: { userId: me.id }, select: { id: true } });
  if (!e) return null;
  const a = await db.paymentAccount.findUnique({ where: { employeeId: e.id }, select: accountSelect });
  return a ? { ...accountView(a), accountNumber: a.accountNumber } : null;
}

// ---------- reading: everyone's pay (HR and Super Admin) ----------

export type PersonRow = {
  employeeId: string; name: string; title: string; department: string | null; role: RoleName; status: string; startDate: string;
  gross: number | null; net: number | null; effectiveFrom: string | null; lastChange: string | null; lastChangePercent: number | null; pending: number; account: "none" | "unverified" | "verified"; openAdvance: boolean;
};
export type PeopleSalary = {
  rows: PersonRow[];
  totals: { withSalary: number; without: number; monthlyGross: number; monthlyNet: number; average: number; pendingProposals: number; advancesWaiting: number; draftRuns: number };
};

export async function listPeopleSalary(): Promise<PeopleSalary> {
  await requireRole(...rolesFor("salary.manage"));
  const today = todayIn((await getPolicy()).timezone);
  const [emps, revs, accounts, advances, draftRuns] = await Promise.all([
    db.employee.findMany({ select: { id: true, title: true, startDate: true, status: true, user: { select: { name: true, role: true } }, department: { select: { name: true } } }, orderBy: { user: { name: "asc" } } }),
    db.salaryRevision.findMany({ select: { id: true, employeeId: true, effectiveFrom: true, state: true, basic: true, earnings: true, deductions: true, createdAt: true } }),
    db.paymentAccount.findMany({ select: { employeeId: true, verifiedAt: true } }),
    db.salaryAdvance.findMany({ where: { state: { in: ["REQUESTED", "APPROVED"] } }, select: { employeeId: true, state: true, repaid: true, amount: true } }),
    db.payrollRun.count({ where: { state: "DRAFT" } }),
  ]);
  const rows: PersonRow[] = emps.map((e) => {
    const mine = revs.filter((r) => r.employeeId === e.id).map((r) => ({ id: r.id, effectiveFrom: ymd(r.effectiveFrom)!, state: r.state as "PROPOSED" | "APPROVED" | "REJECTED", basic: r.basic, earnings: r.earnings, deductions: r.deductions, createdAt: r.createdAt }));
    const cur = currentRevision(mine, today);
    const approved = mine.filter((r) => r.state === "APPROVED" && r.effectiveFrom <= today).sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom));
    const prev = approved[1];
    const pkg = cur ? { basic: cur.basic, earnings: lines(cur.earnings), deductions: lines(cur.deductions) } : null;
    const prevGross = prev ? grossOf({ basic: prev.basic, earnings: lines(prev.earnings), deductions: lines(prev.deductions) }) : null;
    const acct = accounts.find((a) => a.employeeId === e.id);
    return {
      employeeId: e.id, name: e.user.name, title: e.title, department: e.department?.name ?? null, role: e.user.role as RoleName, status: e.status, startDate: ymd(e.startDate)!,
      gross: pkg ? grossOf(pkg) : null, net: pkg ? netOf(pkg) : null, effectiveFrom: cur?.effectiveFrom ?? null, lastChange: prev && cur ? cur.effectiveFrom : null,
      lastChangePercent: pkg && prevGross !== null ? incrementPercent(prevGross, grossOf(pkg)) : null, pending: mine.filter((r) => r.state === "PROPOSED").length,
      account: !acct ? "none" : acct.verifiedAt ? "verified" : "unverified", openAdvance: advances.some((a) => a.employeeId === e.id && (a.state === "REQUESTED" || a.repaid < a.amount)),
    };
  });
  const paid = rows.filter((r) => r.gross !== null && r.status !== "EXITED");
  const gross = paid.reduce((s, r) => s + (r.gross ?? 0), 0);
  return {
    rows,
    totals: {
      withSalary: paid.length, without: rows.filter((r) => r.gross === null && r.status !== "EXITED").length, monthlyGross: gross, monthlyNet: paid.reduce((s, r) => s + (r.net ?? 0), 0),
      average: paid.length ? Math.round(gross / paid.length) : 0, pendingProposals: revs.filter((r) => r.state === "PROPOSED").length, advancesWaiting: advances.filter((a) => a.state === "REQUESTED").length, draftRuns,
    },
  };
}

export type PersonForAdmin = PersonSalary & { viewer: { id: string; role: RoleName; canPropose: boolean; canProposeWhy: string | null; needsApproval: boolean; canDecide: boolean; canVerify: boolean; isSelf: boolean } };

export async function getPersonSalary(employeeId: string): Promise<PersonForAdmin | null> {
  const me = await requireRole(...rolesFor("salary.manage"));
  const p = await personSalary(employeeId, { forAdmin: true });
  if (!p) return null;
  const propose = canProposeRevision({ actorRole: me.role, actorId: me.id, targetRole: p.header.role, targetId: p.header.userId });
  return { ...p, viewer: { id: me.id, role: me.role, canPropose: propose.ok, canProposeWhy: propose.ok ? null : propose.error, needsApproval: propose.ok && propose.needsApproval, canDecide: can("salary.approve", me.role), canVerify: p.header.userId !== me.id, isSelf: p.header.userId === me.id } };
}

export type ProposalRow = { id: string; employeeId: string; name: string; title: string; effectiveFrom: string; kind: RevisionKind; gross: number; previousGross: number | null; changePercent: number | null; proposedBy: string; reason: string | null; createdAt: string; canDecide: boolean };

/** Salary changes waiting for a Super Admin. HR sees the same list (read only) so they can chase it. */
export async function listProposals(): Promise<ProposalRow[]> {
  const me = await requireRole(...rolesFor("salary.manage"));
  const rows = await db.salaryRevision.findMany({
    where: { state: "PROPOSED" }, orderBy: { createdAt: "asc" }, take: 100,
    select: { id: true, employeeId: true, effectiveFrom: true, basic: true, earnings: true, deductions: true, kind: true, reason: true, createdAt: true, proposedBy: { select: { name: true } }, employee: { select: { title: true, userId: true, user: { select: { name: true } }, salaryRevisions: { where: { state: "APPROVED" }, select: { id: true, effectiveFrom: true, state: true, basic: true, earnings: true, deductions: true } } } } },
  });
  return rows.map((r) => {
    const gross = grossOf({ basic: r.basic, earnings: lines(r.earnings), deductions: lines(r.deductions) });
    const before = currentRevision(r.employee.salaryRevisions.map((x) => ({ id: x.id, effectiveFrom: ymd(x.effectiveFrom)!, state: "APPROVED" as const, basic: x.basic, earnings: x.earnings, deductions: x.deductions })), ymd(r.effectiveFrom)!);
    const previousGross = before ? grossOf({ basic: before.basic, earnings: lines(before.earnings), deductions: lines(before.deductions) }) : null;
    return { id: r.id, employeeId: r.employeeId, name: r.employee.user.name, title: r.employee.title, effectiveFrom: ymd(r.effectiveFrom)!, kind: r.kind as RevisionKind, gross, previousGross, changePercent: previousGross === null ? null : incrementPercent(previousGross, gross), proposedBy: r.proposedBy.name, reason: r.reason, createdAt: r.createdAt.toISOString(), canDecide: can("salary.approve", me.role) && r.employee.userId !== me.id };
  });
}

/** What the sidebar badge counts: things waiting for this person to decide. */
export async function salaryWaitingCount(userId: string): Promise<number> {
  try {
    const u = await db.user.findUnique({ where: { id: userId }, select: { role: true } });
    if (!u || !can("salary.manage", u.role as RoleName)) return 0;
    const advances = await db.salaryAdvance.count({ where: { state: "REQUESTED", employee: { userId: { not: userId }, ...(u.role === "SUPER_ADMIN" ? {} : { user: { role: "EMPLOYEE" } }) } } });
    const proposals = u.role === "SUPER_ADMIN" ? await db.salaryRevision.count({ where: { state: "PROPOSED" } }) : 0;
    return advances + proposals;
  } catch { return 0; }
}

// ---------- writing: salary packages ----------

export async function proposeRevision(employeeId: string, raw: Record<string, unknown>): Promise<{ id: string; approved: boolean }> {
  const me = await requireRole(...rolesFor("salary.manage"));
  const target = await db.employee.findUnique({ where: { id: employeeId }, select: { id: true, userId: true, user: { select: { role: true, name: true } } } });
  if (!target) throw new SalaryError("That person was not found.");
  const allowed = canProposeRevision({ actorRole: me.role, actorId: me.id, targetRole: target.user.role as RoleName, targetId: target.userId });
  if (!allowed.ok) throw new SalaryError(allowed.error);
  const v = checkPackage(raw);
  if (!v.ok) throw new SalaryError(v.error);
  const same = await db.salaryRevision.findFirst({ where: { employeeId, effectiveFrom: new Date(`${v.value.effectiveFrom}T00:00:00Z`), state: { in: ["PROPOSED", "APPROVED"] } }, select: { id: true } });
  if (same) throw new SalaryError("There is already a salary starting on that date. Pick another date, or reject the earlier one.");
  const now = new Date();
  const row = await db.salaryRevision.create({
    data: {
      employeeId, effectiveFrom: new Date(`${v.value.effectiveFrom}T00:00:00Z`), basic: v.value.basic, earnings: asJson(v.value.earnings), deductions: asJson(v.value.deductions), kind: v.value.kind, reason: v.value.reason,
      proposedById: me.id, state: allowed.needsApproval ? "PROPOSED" : "APPROVED", ...(allowed.needsApproval ? {} : { decidedById: me.id, decidedAt: now }),
    },
    select: { id: true },
  });
  await emit(me.id, "salary.proposed", "SalaryRevision", row.id, { employeeId, approved: !allowed.needsApproval });
  if (!allowed.needsApproval) await notify(me.id, [target.userId], "Your salary was updated", `Your salary has changed from ${v.value.effectiveFrom}. Open Salary to see the details.`);
  return { id: row.id, approved: !allowed.needsApproval };
}

export async function decideRevision(revisionId: string, decision: "approve" | "reject", note?: unknown): Promise<void> {
  const me = await requireRole(...rolesFor("salary.approve"));
  const r = await db.salaryRevision.findUnique({ where: { id: revisionId }, select: { id: true, state: true, employeeId: true, effectiveFrom: true, proposedById: true, employee: { select: { userId: true } } } });
  if (!r) throw new SalaryError("That change was not found.");
  const ok = canDecideRevision({ actorRole: me.role, state: r.state });
  if (!ok.ok) throw new SalaryError(ok.error);
  if (r.employee.userId === me.id) throw new SalaryError("You cannot decide a change to your own salary. Another Super Admin has to.");
  const text = typeof note === "string" ? note.trim().slice(0, 500) : "";
  if (decision === "reject" && text.length < 3) throw new SalaryError("Say why you are rejecting it.");
  if (decision === "approve") {
    const clash = await db.salaryRevision.findFirst({ where: { employeeId: r.employeeId, effectiveFrom: r.effectiveFrom, state: "APPROVED", NOT: { id: r.id } }, select: { id: true } });
    if (clash) throw new SalaryError("Another approved salary already starts on that date.");
  }
  const done = await db.salaryRevision.updateMany({ where: { id: r.id, state: "PROPOSED" }, data: { state: decision === "approve" ? "APPROVED" : "REJECTED", decidedById: me.id, decidedAt: new Date(), decisionNote: text || null } });
  if (done.count !== 1) throw new SalaryError("This change has already been decided.");
  await emit(me.id, "salary.decided", "SalaryRevision", r.id, { decision, employeeId: r.employeeId });
  if (decision === "approve") await notify(me.id, [r.employee.userId], "Your salary was updated", `Your salary has changed from ${ymd(r.effectiveFrom)}. Open Salary to see the details.`);
  else await notify(me.id, [r.proposedById], "Salary change rejected", `The salary change you proposed was not approved: ${text}`);
}

// ---------- writing: payment account ----------

export async function savePaymentAccount(raw: Record<string, unknown>): Promise<void> {
  const me = await requireRole();
  const e = await db.employee.findUnique({ where: { userId: me.id }, select: { id: true } });
  if (!e) throw new SalaryError("You do not have an employee record yet.");
  const v = checkAccount(raw);
  if (!v.ok) throw new SalaryError(v.error);
  const before = await db.paymentAccount.findUnique({ where: { employeeId: e.id }, select: { method: true, bankName: true, branch: true, accountName: true, accountNumber: true } });
  const same = before && before.method === v.value.method && before.bankName === v.value.bankName && before.branch === v.value.branch && before.accountName === v.value.accountName && before.accountNumber === v.value.accountNumber;
  if (same) return; // nothing changed: keep it confirmed
  const data = { ...v.value, verifiedAt: null, verifiedById: null }; // a changed account has to be confirmed again
  await db.paymentAccount.upsert({ where: { employeeId: e.id }, create: { employeeId: e.id, ...data }, update: data });
  await emit(me.id, "salary.account_saved", "PaymentAccount", e.id);
}

export async function verifyPaymentAccount(employeeId: string): Promise<void> {
  const me = await requireRole(...rolesFor("salary.manage"));
  const e = await db.employee.findUnique({ where: { id: employeeId }, select: { userId: true, paymentAccount: { select: { id: true } } } });
  if (!e?.paymentAccount) throw new SalaryError("This person has not saved a payment account.");
  if (e.userId === me.id) throw new SalaryError("You cannot confirm your own account. Another admin has to.");
  await db.paymentAccount.update({ where: { employeeId }, data: { verifiedAt: new Date(), verifiedById: me.id } });
  await emit(me.id, "salary.account_verified", "PaymentAccount", employeeId);
}

// ---------- writing: advances ----------

const openAdvanceWhere = (employeeId: string) => ({ employeeId, OR: [{ state: "REQUESTED" as const }, { state: "APPROVED" as const }] });

export async function requestAdvance(raw: Record<string, unknown>): Promise<void> {
  const me = await requireRole();
  const e = await db.employee.findUnique({ where: { userId: me.id }, select: { id: true } });
  if (!e) throw new SalaryError("You do not have an employee record yet.");
  const policy = await getPolicy();
  const revs = await db.salaryRevision.findMany({ where: { employeeId: e.id, state: "APPROVED" }, select: { id: true, effectiveFrom: true, state: true, basic: true } });
  const cur = currentRevision(revs.map((r) => ({ id: r.id, effectiveFrom: ymd(r.effectiveFrom)!, state: r.state as "APPROVED", basic: r.basic })), todayIn(policy.timezone));
  if (!cur) throw new SalaryError("Your salary has not been set yet, so an advance cannot be worked out.");
  const hasOpen = (await db.salaryAdvance.count({ where: { ...openAdvanceWhere(e.id) } })) > 0;
  const v = checkAdvanceRequest({ amount: raw.amount, installments: raw.installments, reason: raw.reason, basic: cur.basic, hasOpen });
  if (!v.ok) throw new SalaryError(v.error);
  const row = await db.salaryAdvance.create({ data: { employeeId: e.id, ...v.value }, select: { id: true } });
  await emit(me.id, "advance.requested", "SalaryAdvance", row.id);
}

export async function cancelAdvance(id: string): Promise<void> {
  const me = await requireRole();
  const done = await db.salaryAdvance.updateMany({ where: { id, state: "REQUESTED", employee: { userId: me.id } }, data: { state: "CANCELLED" } });
  if (done.count !== 1) throw new SalaryError("That request cannot be cancelled any more.");
  await emit(me.id, "advance.decided", "SalaryAdvance", id, { decision: "cancelled" });
}

export type AdvanceQueueRow = AdvanceView & { employeeId: string; name: string; title: string; basic: number | null; canDecide: boolean; why: string | null };

export async function listAdvanceQueue(): Promise<AdvanceQueueRow[]> {
  const me = await requireRole(...rolesFor("salary.manage"));
  const today = todayIn((await getPolicy()).timezone);
  const rows = await db.salaryAdvance.findMany({ select: { ...advanceSelect, employeeId: true, employee: { select: { title: true, userId: true, user: { select: { name: true, role: true } }, salaryRevisions: { where: { state: "APPROVED" }, select: { id: true, effectiveFrom: true, state: true, basic: true } } } } }, orderBy: [{ createdAt: "desc" }], take: 200 });
  const sorted = rows.sort((a, b) => Number(b.state === "REQUESTED") - Number(a.state === "REQUESTED"));
  return sorted.map((a) => {
    const cur = currentRevision(a.employee.salaryRevisions.map((r) => ({ id: r.id, effectiveFrom: ymd(r.effectiveFrom)!, state: "APPROVED" as const, basic: r.basic })), today);
    const ok = canDecideAdvance({ actorRole: me.role, actorId: me.id, ownerRole: a.employee.user.role as RoleName, ownerId: a.employee.userId, state: a.state });
    return { ...advanceView(a), employeeId: a.employeeId, name: a.employee.user.name, title: a.employee.title, basic: cur?.basic ?? null, canDecide: ok.ok, why: ok.ok || a.state !== "REQUESTED" ? null : ok.error };
  });
}

export async function decideAdvance(id: string, decision: "approve" | "reject", note?: unknown): Promise<void> {
  const me = await requireRole(...rolesFor("salary.manage"));
  const a = await db.salaryAdvance.findUnique({ where: { id }, select: { id: true, state: true, amount: true, installments: true, employee: { select: { userId: true, user: { select: { role: true } } } } } });
  if (!a) throw new SalaryError("That request was not found.");
  const ok = canDecideAdvance({ actorRole: me.role, actorId: me.id, ownerRole: a.employee.user.role as RoleName, ownerId: a.employee.userId, state: a.state });
  if (!ok.ok) throw new SalaryError(ok.error);
  const text = typeof note === "string" ? note.trim().slice(0, 500) : "";
  if (decision === "reject" && text.length < 3) throw new SalaryError("Say why you are turning it down.");
  const done = await db.salaryAdvance.updateMany({ where: { id, state: "REQUESTED" }, data: { state: decision === "approve" ? "APPROVED" : "REJECTED", decidedById: me.id, decidedAt: new Date(), decisionNote: text || null } });
  if (done.count !== 1) throw new SalaryError("This request has already been answered.");
  await emit(me.id, "advance.decided", "SalaryAdvance", id, { decision });
  await notify(me.id, [a.employee.userId], decision === "approve" ? "Salary advance approved" : "Salary advance not approved",
    decision === "approve" ? `Your advance was approved. It is taken from your pay in ${a.installments} monthly instalment${a.installments === 1 ? "" : "s"}.${text ? `\n\n${text}` : ""}` : `Your advance request was not approved: ${text}`);
}

// ---------- payroll ----------

export type RunRow = { id: string; month: string; monthLabel: string; state: "DRAFT" | "APPROVED" | "PAID"; slips: number; gross: number; net: number; flagged: number; preparedBy: string; approvedBy: string | null; paidAt: string | null };

export async function listPayrollRuns(): Promise<{ runs: RunRow[]; nextMonth: string }> {
  await requireRole(...rolesFor("salary.manage"));
  const [runs, policy] = await Promise.all([
    db.payrollRun.findMany({ orderBy: { month: "desc" }, take: 36, select: { id: true, month: true, state: true, paidAt: true, preparedBy: { select: { name: true } }, approvedBy: { select: { name: true } }, payslips: { select: { gross: true, net: true, flags: true } } } }),
    getPolicy(),
  ]);
  const thisMonth = todayIn(policy.timezone).slice(0, 7);
  const taken = new Set(runs.map((r) => r.month));
  let next = thisMonth;
  while (taken.has(next)) next = DateTime.fromISO(`${next}-01`).minus({ months: 1 }).toFormat("yyyy-LL"); // the latest month that has no run yet
  return {
    nextMonth: next,
    runs: runs.map((r) => ({ id: r.id, month: r.month, monthLabel: fmtMonth(r.month), state: r.state, slips: r.payslips.length, gross: r.payslips.reduce((s, p) => s + p.gross, 0), net: r.payslips.reduce((s, p) => s + p.net, 0), flagged: r.payslips.filter((p) => strings(p.flags).length > 0).length, preparedBy: r.preparedBy.name, approvedBy: r.approvedBy?.name ?? null, paidAt: iso(r.paidAt) })),
  };
}

export type SlipView = {
  id: string; employeeId: string; name: string; title: string; basic: number; earnings: Line[]; deductions: Line[]; adjustments: Adjustment[]; gross: number; notEmployedCut: number; unpaidCut: number; advanceRepayment: number; totalDeductions: number; net: number;
  workingDays: number; employedDays: number; presentDays: number; paidLeaveDays: number; unpaidLeaveDays: number; absentDays: number; flags: string[]; account: "none" | "unverified" | "verified"; method: AccountMethod | null;
};
export type RunView = { run: RunRow & { workingDays: number; note: string | null; paymentRef: string | null; paidBy: string | null; approvedAt: string | null }; slips: SlipView[]; missing: { employeeId: string; name: string }[]; viewer: { canApprove: boolean; canPay: boolean; canEdit: boolean; isSuper: boolean } };

const slipFull = { id: true, employeeId: true, basic: true, earnings: true, deductions: true, adjustments: true, gross: true, notEmployedCut: true, unpaidCut: true, advanceRepayment: true, totalDeductions: true, net: true, workingDays: true, employedDays: true, presentDays: true, paidLeaveDays: true, unpaidLeaveDays: true, absentDays: true, flags: true, employee: { select: { title: true, user: { select: { name: true } }, paymentAccount: { select: { method: true, verifiedAt: true } } } } } as const;

export async function getPayrollRun(month: string): Promise<RunView | null> {
  const me = await requireRole(...rolesFor("salary.manage"));
  if (!isMonth(month)) return null;
  const run = await db.payrollRun.findUnique({ where: { month }, select: { id: true, month: true, state: true, workingDays: true, note: true, paymentRef: true, paidAt: true, approvedAt: true, preparedBy: { select: { name: true } }, approvedBy: { select: { name: true } }, paidBy: { select: { name: true } }, payslips: { select: slipFull } } });
  if (!run) return null;
  const slips: SlipView[] = run.payslips.map((s) => ({
    id: s.id, employeeId: s.employeeId, name: s.employee.user.name, title: s.employee.title, basic: s.basic, earnings: lines(s.earnings), deductions: lines(s.deductions), adjustments: adjustmentsOf(s.adjustments), gross: s.gross, notEmployedCut: s.notEmployedCut, unpaidCut: s.unpaidCut,
    advanceRepayment: s.advanceRepayment, totalDeductions: s.totalDeductions, net: s.net, workingDays: s.workingDays, employedDays: s.employedDays, presentDays: s.presentDays, paidLeaveDays: s.paidLeaveDays, unpaidLeaveDays: s.unpaidLeaveDays, absentDays: s.absentDays,
    flags: strings(s.flags), account: (!s.employee.paymentAccount ? "none" : s.employee.paymentAccount.verifiedAt ? "verified" : "unverified") as SlipView["account"], method: (s.employee.paymentAccount?.method as AccountMethod | undefined) ?? null,
  })).sort((a, b) => a.name.localeCompare(b.name));
  const missing = run.state === "DRAFT" ? await peopleWithoutSlip(month, new Set(run.payslips.map((s) => s.employeeId))) : [];
  return {
    run: { id: run.id, month: run.month, monthLabel: fmtMonth(run.month), state: run.state, slips: slips.length, gross: slips.reduce((s, p) => s + p.gross, 0), net: slips.reduce((s, p) => s + p.net, 0), flagged: slips.filter((s) => s.flags.length).length, preparedBy: run.preparedBy.name, approvedBy: run.approvedBy?.name ?? null, paidAt: iso(run.paidAt), workingDays: run.workingDays, note: run.note, paymentRef: run.paymentRef, paidBy: run.paidBy?.name ?? null, approvedAt: iso(run.approvedAt) },
    slips, missing, viewer: { canApprove: can("salary.approve", me.role) && run.state === "DRAFT", canPay: run.state === "APPROVED", canEdit: run.state === "DRAFT", isSuper: can("salary.approve", me.role) },
  };
}

/** People who worked in the month but have no approved salary that applies, so no payslip could be made. */
async function peopleWithoutSlip(month: string, have: Set<string>) {
  const first = new Date(`${month}-01T00:00:00Z`), last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0));
  const emps = await db.employee.findMany({ where: { startDate: { lte: last }, OR: [{ endDate: null }, { endDate: { gte: first } }] }, select: { id: true, user: { select: { name: true } } } });
  return emps.filter((e) => !have.has(e.id)).map((e) => ({ employeeId: e.id, name: e.user.name }));
}

type SlipData = Prisma.PayslipUncheckedCreateInput;

async function buildSlips(month: string, keep: Map<string, Adjustment[]> = new Map()): Promise<{ slips: Omit<SlipData, "runId">[]; workingDays: number }> {
  const first = new Date(`${month}-01T00:00:00Z`), last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0));
  const emps = await db.employee.findMany({
    where: { startDate: { lte: last }, OR: [{ endDate: null }, { endDate: { gte: first } }] },
    select: { id: true, startDate: true, endDate: true, salaryRevisions: { where: { state: "APPROVED", effectiveFrom: { lte: last } }, select: { id: true, effectiveFrom: true, state: true, basic: true, earnings: true, deductions: true } }, salaryAdvances: { where: { state: "APPROVED" }, select: { id: true, amount: true, installments: true, repaid: true } } },
  });
  const facts = await monthFacts(month, emps);
  const out: Omit<SlipData, "runId">[] = [];
  let workingDays = 0;
  for (const e of emps) {
    const rev = currentRevision(e.salaryRevisions.map((r) => ({ id: r.id, effectiveFrom: ymd(r.effectiveFrom)!, state: "APPROVED" as const, basic: r.basic, earnings: r.earnings, deductions: r.deductions })), facts.lastDay);
    if (!rev) continue;
    const a = facts.result.get(e.id)!;
    workingDays = a.workingDays;
    if (a.employedDays === 0) continue;
    const adv = e.salaryAdvances.find((x) => x.repaid < x.amount) ?? null;
    const adjustments = keep.get(e.id) ?? [];
    const pkg = { basic: rev.basic, earnings: lines(rev.earnings), deductions: lines(rev.deductions) };
    const s = computeSlip({ revision: pkg, attendance: { workingDays: a.workingDays, employedDays: a.employedDays, unpaidDays: unpaidOf(a) }, adjustments, advanceInstallment: adv ? advanceInstallment(adv) : 0 });
    out.push({
      employeeId: e.id, revisionId: rev.id, basic: pkg.basic, earnings: asJson(pkg.earnings), deductions: asJson(pkg.deductions), adjustments: asJson(adjustments), gross: s.gross, notEmployedCut: s.notEmployedCut, unpaidCut: s.unpaidCut,
      advanceRepayment: s.advance, advanceId: adv && s.advance > 0 ? adv.id : null, totalDeductions: s.totalDeductions, net: s.net, workingDays: a.workingDays, employedDays: a.employedDays, presentDays: a.presentDays,
      paidLeaveDays: a.paidLeaveDays, unpaidLeaveDays: a.unpaidLeaveDays, absentDays: a.absentDays, flags: asJson(s.flags),
    });
  }
  return { slips: out, workingDays };
}

export async function preparePayroll(month: string): Promise<void> {
  const me = await requireRole(...rolesFor("salary.manage"));
  if (!isMonth(month)) throw new SalaryError("Choose a month.");
  const policy = await getPolicy();
  if (month > todayIn(policy.timezone).slice(0, 7)) throw new SalaryError("That month has not started yet.");
  if (await db.payrollRun.findUnique({ where: { month }, select: { id: true } })) throw new SalaryError(`A payroll run for ${fmtMonth(month)} already exists.`);
  const { slips, workingDays } = await buildSlips(month);
  if (slips.length === 0) throw new SalaryError("Nobody has an approved salary for that month, so there is nothing to pay yet.");
  const run = await db.$transaction(async (tx) => {
    const r = await tx.payrollRun.create({ data: { month, workingDays, preparedById: me.id }, select: { id: true } });
    await tx.payslip.createMany({ data: slips.map((s) => ({ ...s, runId: r.id }) as SlipData) });
    return r;
  });
  await emit(me.id, "payroll.prepared", "PayrollRun", run.id, { month });
}

/** Rebuild a draft from the latest attendance, leave and salaries. Bonuses and fines that HR added are kept. */
export async function recalculatePayroll(month: string): Promise<void> {
  const me = await requireRole(...rolesFor("salary.manage"));
  const run = await db.payrollRun.findUnique({ where: { month }, select: { id: true, state: true, payslips: { select: { employeeId: true, adjustments: true } } } });
  if (!run) throw new SalaryError("That payroll run was not found.");
  if (run.state !== "DRAFT") throw new SalaryError("Only a draft can be recalculated. Ask the Super Admin to reopen it.");
  const keep = new Map(run.payslips.map((p) => [p.employeeId, adjustmentsOf(p.adjustments)]));
  const { slips, workingDays } = await buildSlips(month, keep);
  await db.$transaction(async (tx) => {
    const fresh = await tx.payrollRun.updateMany({ where: { id: run.id, state: "DRAFT" }, data: { workingDays } });
    if (fresh.count !== 1) throw new SalaryError("This run changed while you were working. Open it again.");
    await tx.payslip.deleteMany({ where: { runId: run.id } });
    await tx.payslip.createMany({ data: slips.map((s) => ({ ...s, runId: run.id }) as SlipData) });
  });
  await emit(me.id, "payroll.adjusted", "PayrollRun", run.id, { month, recalculated: true });
}

const MAX_ADJUSTMENTS = 10;

async function rewriteSlip(slipId: string, change: (list: Adjustment[]) => Adjustment[], actorId: string) {
  const s = await db.payslip.findUnique({ where: { id: slipId }, select: { id: true, basic: true, earnings: true, deductions: true, adjustments: true, advanceRepayment: true, workingDays: true, employedDays: true, absentDays: true, unpaidLeaveDays: true, run: { select: { id: true, state: true } } } });
  if (!s) throw new SalaryError("That payslip was not found.");
  if (s.run.state !== "DRAFT") throw new SalaryError("Only a draft run can be changed.");
  const list = change(adjustmentsOf(s.adjustments));
  if (list.length > MAX_ADJUSTMENTS) throw new SalaryError(`Use at most ${MAX_ADJUSTMENTS} adjustments on one payslip.`);
  const r = computeSlip({ revision: { basic: s.basic, earnings: lines(s.earnings), deductions: lines(s.deductions) }, attendance: { workingDays: s.workingDays, employedDays: s.employedDays, unpaidDays: s.absentDays + s.unpaidLeaveDays }, adjustments: list, advanceInstallment: s.advanceRepayment });
  const done = await db.payslip.updateMany({ where: { id: s.id, run: { state: "DRAFT" } }, data: { adjustments: asJson(list), totalDeductions: r.totalDeductions, net: r.net, flags: asJson(r.flags) } });
  if (done.count !== 1) throw new SalaryError("This run changed while you were working. Open it again.");
  await emit(actorId, "payroll.adjusted", "Payslip", s.id, { runId: s.run.id });
}

export async function addAdjustment(slipId: string, raw: Record<string, unknown>): Promise<void> {
  const me = await requireRole(...rolesFor("salary.manage"));
  const v = checkAdjustment(raw);
  if (!v.ok) throw new SalaryError(v.error);
  await rewriteSlip(slipId, (l) => [...l, v.value], me.id);
}

export async function removeAdjustment(slipId: string, index: number): Promise<void> {
  const me = await requireRole(...rolesFor("salary.manage"));
  if (!Number.isInteger(index) || index < 0) throw new SalaryError("That line was not found.");
  await rewriteSlip(slipId, (l) => { if (index >= l.length) throw new SalaryError("That line was not found."); return l.filter((_, i) => i !== index); }, me.id);
}

export async function decidePayroll(month: string, action: PayrollAction, extra?: { reference?: unknown }): Promise<void> {
  const me = await requireRole(...rolesFor("salary.manage"));
  const run = await db.payrollRun.findUnique({ where: { month }, select: { id: true, state: true, payslips: { select: { id: true, employeeId: true, advanceId: true, advanceRepayment: true, flags: true, employee: { select: { userId: true } } } } } });
  if (!run) throw new SalaryError("That payroll run was not found.");
  const flagged = run.payslips.filter((p) => strings(p.flags).length > 0).length;
  const t = payrollTransition(run.state, action, me.role, { slips: run.payslips.length, flagged });
  if (!t.ok) throw new SalaryError(t.error);
  const now = new Date();
  if (t.state === "DELETED") {
    const gone = await db.payrollRun.deleteMany({ where: { id: run.id, state: "DRAFT" } });
    if (gone.count !== 1) throw new SalaryError("This run changed while you were working. Open it again.");
  } else {
    const reference = typeof extra?.reference === "string" ? extra.reference.trim().slice(0, 80) : "";
    await db.$transaction(async (tx) => {
      const data: Prisma.PayrollRunUpdateManyMutationInput & { approvedById?: string | null; paidById?: string | null } =
        action === "approve" ? { state: "APPROVED", approvedById: me.id, approvedAt: now }
        : action === "pay" ? { state: "PAID", paidById: me.id, paidAt: now, paymentRef: reference || null }
        : { state: "DRAFT", approvedById: null, approvedAt: null };
      const moved = await tx.payrollRun.updateMany({ where: { id: run.id, state: run.state }, data: data as Prisma.PayrollRunUpdateManyMutationInput });
      if (moved.count !== 1) throw new SalaryError("This run changed while you were working. Open it again.");
      if (action === "pay") {
        for (const p of run.payslips.filter((x) => x.advanceId && x.advanceRepayment > 0)) {
          const adv = await tx.salaryAdvance.update({ where: { id: p.advanceId! }, data: { repaid: { increment: p.advanceRepayment } }, select: { id: true, repaid: true, amount: true } });
          if (adv.repaid >= adv.amount) await tx.salaryAdvance.update({ where: { id: adv.id }, data: { state: "REPAID" } });
        }
      }
    });
  }
  await emit(me.id, "payroll.decided", "PayrollRun", run.id, { month, action });
  if (action === "pay") await notify(me.id, run.payslips.map((p) => p.employee.userId), `Your ${fmtMonth(month)} payslip is ready`, `Your pay for ${fmtMonth(month)} has been paid. Open Salary to see your payslip.`);
}

// ---------- a payslip ----------

export type PayslipDetail = {
  id: string; month: string; monthLabel: string; state: "DRAFT" | "APPROVED" | "PAID"; paidAt: string | null; paymentRef: string | null; person: PersonHeader;
  basic: number; earnings: Line[]; deductions: Line[]; adjustments: Adjustment[]; gross: number; notEmployedCut: number; unpaidCut: number; advanceRepayment: number; totalDeductions: number; net: number;
  attendance: { workingDays: number; employedDays: number; presentDays: number; paidLeaveDays: number; unpaidLeaveDays: number; absentDays: number }; payTo: { method: AccountMethod; label: string } | null;
};

/** The owner reads a payslip once it is paid; HR and the Super Admin read any. */
export async function getPayslip(id: string): Promise<PayslipDetail | null> {
  const me = await requireRole();
  const s = await db.payslip.findUnique({ where: { id }, select: { ...slipFull, run: { select: { month: true, state: true, paidAt: true, paymentRef: true } }, employee: { select: { ...headerSelect, paymentAccount: { select: accountSelect } } } } });
  if (!s) return null;
  const admin = can("salary.manage", me.role);
  if (!admin && !(s.employee.userId === me.id && s.run.state === "PAID")) throw new Forbidden("payslip");
  const acct = s.employee.paymentAccount;
  return {
    id: s.id, month: s.run.month, monthLabel: fmtMonth(s.run.month), state: s.run.state, paidAt: iso(s.run.paidAt), paymentRef: s.run.paymentRef, person: headerOf(s.employee), basic: s.basic, earnings: lines(s.earnings), deductions: lines(s.deductions), adjustments: adjustmentsOf(s.adjustments),
    gross: s.gross, notEmployedCut: s.notEmployedCut, unpaidCut: s.unpaidCut, advanceRepayment: s.advanceRepayment, totalDeductions: s.totalDeductions, net: s.net,
    attendance: { workingDays: s.workingDays, employedDays: s.employedDays, presentDays: s.presentDays, paidLeaveDays: s.paidLeaveDays, unpaidLeaveDays: s.unpaidLeaveDays, absentDays: s.absentDays },
    payTo: acct ? { method: acct.method as AccountMethod, label: `${acct.method === "BANK" ? acct.bankName ?? "Bank" : acct.method === "CASH" ? "Cash" : acct.method === "BKASH" ? "bKash" : "Nagad"} ${maskAccount(acct.accountNumber)}`.trim() } : null,
  };
}
