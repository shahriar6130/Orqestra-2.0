// Pay rules: packages, payslips, advances and payroll runs. Pure code (no database, no clock) so every rule can be tested alone.
// Money is whole taka (BDT). A package is a basic salary plus named earnings (house rent, medical...) and named recurring deductions
// (provident fund, income tax...). A payslip is that package for one month, adjusted for the days actually worked.
import { DateTime } from "luxon";
import { isWorkingDay, leaveDays as leaveDaysBetween, type Policy } from "./hr-policy";

export const AMOUNT_MAX = 100_000_000;
export const LINE_NAME_MAX = 60;
export const MAX_LINES = 12;
export const REASON_MAX = 500;
export const REVISION_KINDS = ["HIRE", "INCREMENT", "PROMOTION", "CORRECTION"] as const;
export type RevisionKind = (typeof REVISION_KINDS)[number];
export const REVISION_LABEL: Record<RevisionKind, string> = { HIRE: "Starting salary", INCREMENT: "Increment", PROMOTION: "Promotion", CORRECTION: "Correction" };
export const ADJUSTMENT_KINDS = ["BONUS", "ALLOWANCE", "OVERTIME", "REIMBURSEMENT", "DEDUCTION", "OTHER"] as const;
export type AdjustmentKind = (typeof ADJUSTMENT_KINDS)[number];
export const ADJUSTMENT_LABEL: Record<AdjustmentKind, string> = { BONUS: "Bonus", ALLOWANCE: "Allowance", OVERTIME: "Overtime", REIMBURSEMENT: "Reimbursement", DEDUCTION: "Deduction", OTHER: "Other" };
export const ADVANCE_MIN = 1000;

const BDT = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });
/** "৳ 1,25,000": taka with the lakh grouping people read. A minus sign stays visible. */
export const fmtMoney = (n: number): string => (n < 0 ? `−৳ ${BDT.format(-n)}` : `৳ ${BDT.format(n)}`);

const isAmount = (v: unknown, min = 0): v is number => typeof v === "number" && Number.isInteger(v) && v >= min && v <= AMOUNT_MAX;
const ymd = (v: unknown): string | null => {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  const d = new Date(`${v}T00:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v ? null : v;
};

export type Line = { name: string; amount: number };
export type PackageFacts = { basic: number; earnings: Line[]; deductions: Line[] };

export function checkLines(raw: unknown): { ok: true; lines: Line[] } | { ok: false; error: string } {
  if (raw === undefined || raw === null) return { ok: true, lines: [] };
  if (!Array.isArray(raw)) return { ok: false, error: "The lines are not in a form I can read." };
  const lines: Line[] = [];
  for (const x of raw) {
    const r = x as { name?: unknown; amount?: unknown };
    const name = typeof r?.name === "string" ? r.name.trim() : "";
    const blank = name === "" && (r?.amount === 0 || r?.amount === undefined || r?.amount === null || r?.amount === "");
    if (blank) continue; // an untouched row of the form
    if (!name) return { ok: false, error: "Give every line a name." };
    if (name.length > LINE_NAME_MAX) return { ok: false, error: `Keep a line name under ${LINE_NAME_MAX} characters.` };
    if (!isAmount(r.amount)) return { ok: false, error: `The amount for "${name}" must be a whole number of taka, zero or more.` };
    lines.push({ name, amount: r.amount });
  }
  if (lines.length > MAX_LINES) return { ok: false, error: `Use at most ${MAX_LINES} lines.` };
  const seen = new Set<string>();
  for (const l of lines) { const k = l.name.toLowerCase(); if (seen.has(k)) return { ok: false, error: `"${l.name}" is listed twice.` }; seen.add(k); }
  return { ok: true, lines };
}

export const sum = (lines: Line[]) => lines.reduce((s, l) => s + l.amount, 0);
export const grossOf = (p: PackageFacts) => p.basic + sum(p.earnings);
export const netOf = (p: PackageFacts) => grossOf(p) - sum(p.deductions);

export type PackageInput = PackageFacts & { effectiveFrom: string; kind: RevisionKind; reason: string | null };

export function checkPackage(raw: { basic?: unknown; earnings?: unknown; deductions?: unknown; effectiveFrom?: unknown; kind?: unknown; reason?: unknown }): { ok: true; value: PackageInput } | { ok: false; error: string } {
  if (!isAmount(raw.basic, 1)) return { ok: false, error: "Enter the basic salary as a whole number of taka." };
  const earnings = checkLines(raw.earnings); if (!earnings.ok) return earnings;
  const deductions = checkLines(raw.deductions); if (!deductions.ok) return deductions;
  const effectiveFrom = ymd(raw.effectiveFrom);
  if (!effectiveFrom) return { ok: false, error: "Choose the date this salary starts." };
  if (!(REVISION_KINDS as readonly string[]).includes(raw.kind as string)) return { ok: false, error: "Choose what kind of change this is." };
  const reason = typeof raw.reason === "string" ? raw.reason.trim() : "";
  if (reason.length > REASON_MAX) return { ok: false, error: `Keep the reason under ${REASON_MAX} characters.` };
  const pkg = { basic: raw.basic, earnings: earnings.lines, deductions: deductions.lines };
  if (grossOf(pkg) > AMOUNT_MAX) return { ok: false, error: "That total is too large." };
  if (sum(pkg.deductions) > grossOf(pkg)) return { ok: false, error: "The deductions are more than the gross salary." };
  return { ok: true, value: { ...pkg, effectiveFrom, kind: raw.kind as RevisionKind, reason: reason || null } };
}

/** The change from one gross to another, in percent with one decimal. Null when there was no earlier pay to compare to. */
export const incrementPercent = (from: number, to: number): number | null => (from > 0 ? Math.round(((to - from) / from) * 1000) / 10 : null);

// ---------- which package applies, and who may change it ----------

export type RevisionFact = { id: string; effectiveFrom: string; state: "PROPOSED" | "APPROVED" | "REJECTED"; basic: number };
/** The latest approved package that has already started on the given date. */
export function currentRevision<T extends RevisionFact>(revisions: T[], onDate: string): T | null {
  const live = revisions.filter((r) => r.state === "APPROVED" && r.effectiveFrom <= onDate).sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom));
  return live[0] ?? null;
}

type Role = "SUPER_ADMIN" | "ADMIN" | "EMPLOYEE";
/** HR sets pay for employees (not for themselves, other admins or the owner); the Super Admin sets anyone's. */
export function canProposeRevision(c: { actorRole: Role; actorId: string; targetRole: Role; targetId: string }): { ok: true; needsApproval: boolean } | { ok: false; error: string } {
  if (c.actorRole === "SUPER_ADMIN") return { ok: true, needsApproval: false };
  if (c.actorRole !== "ADMIN") return { ok: false, error: "Only HR or the Super Admin can change a salary." };
  if (c.targetId === c.actorId) return { ok: false, error: "You cannot propose a change to your own salary. Ask the Super Admin." };
  if (c.targetRole !== "EMPLOYEE") return { ok: false, error: "Only the Super Admin can change an admin's salary." };
  return { ok: true, needsApproval: true };
}

export function canDecideRevision(c: { actorRole: Role; state: RevisionFact["state"] }): { ok: true } | { ok: false; error: string } {
  if (c.actorRole !== "SUPER_ADMIN") return { ok: false, error: "Only the Super Admin approves a salary change." };
  if (c.state !== "PROPOSED") return { ok: false, error: "This change has already been decided." };
  return { ok: true };
}

// ---------- one person's month ----------

/** The working days (Sunday to Thursday by default, minus holidays) of a month, as ISO dates. */
export function workingDaysOf(month: string, policy: Policy, holidays: Set<string>): string[] {
  const first = DateTime.fromISO(`${month}-01`, { zone: policy.timezone });
  const out: string[] = [];
  for (let d = first; d.month === first.month; d = d.plus({ days: 1 })) { const iso = d.toISODate()!; if (isWorkingDay(iso, policy, holidays)) out.push(iso); }
  return out;
}

export type MonthFacts = { month: string; policy: Policy; holidays: Set<string>; startDate: string; endDate: string | null; presentDates: string[]; leave: { start: string; end: string; paid: boolean }[]; today: string };
export type MonthAttendance = { workingDays: number; employedDays: number; presentDays: number; paidLeaveDays: number; unpaidLeaveDays: number; absentDays: number };

export function monthAttendance(f: MonthFacts): MonthAttendance {
  const days = workingDaysOf(f.month, f.policy, f.holidays);
  const employed = days.filter((d) => d >= f.startDate && (f.endDate === null || d <= f.endDate));
  const present = new Set(f.presentDates);
  const onLeave = (d: string, paid: boolean) => f.leave.some((l) => l.paid === paid && l.start <= d && d <= l.end && leaveDaysBetween(d, d, f.policy, f.holidays) > 0);
  let presentDays = 0, paidLeaveDays = 0, unpaidLeaveDays = 0, absentDays = 0;
  for (const d of employed) {
    if (present.has(d)) presentDays++;
    else if (onLeave(d, true)) paidLeaveDays++;
    else if (onLeave(d, false)) unpaidLeaveDays++;
    else if (d < f.today) absentDays++; // today is not over and later days have not come: neither can be missed yet
  }
  return { workingDays: days.length, employedDays: employed.length, presentDays, paidLeaveDays, unpaidLeaveDays, absentDays };
}

// ---------- a payslip ----------

export type Adjustment = { label: string; kind: AdjustmentKind; amount: number };

export function checkAdjustment(raw: { label?: unknown; kind?: unknown; amount?: unknown }): { ok: true; value: Adjustment } | { ok: false; error: string } {
  const label = typeof raw.label === "string" ? raw.label.trim() : "";
  if (!label) return { ok: false, error: "Say what the adjustment is for." };
  if (label.length > LINE_NAME_MAX) return { ok: false, error: `Keep the label under ${LINE_NAME_MAX} characters.` };
  if (!(ADJUSTMENT_KINDS as readonly string[]).includes(raw.kind as string)) return { ok: false, error: "Choose the kind of adjustment." };
  const kind = raw.kind as AdjustmentKind;
  if (typeof raw.amount !== "number" || !Number.isInteger(raw.amount) || raw.amount === 0 || Math.abs(raw.amount) > 10_000_000) return { ok: false, error: "Enter a whole number of taka, up to 1,00,00,000." };
  if (kind === "DEDUCTION") return { ok: true, value: { label, kind, amount: -Math.abs(raw.amount) } };
  if (raw.amount < 0) return { ok: false, error: `A ${ADJUSTMENT_LABEL[kind].toLowerCase()} adds to the pay. Use the Deduction kind to take money off.` };
  return { ok: true, value: { label, kind, amount: raw.amount } };
}

export type SlipInput = { revision: PackageFacts; attendance: { workingDays: number; employedDays: number; unpaidDays: number }; adjustments: Adjustment[]; advanceInstallment: number };
export type Slip = {
  gross: number; notEmployedCut: number; earned: number; unpaidCut: number; recurring: number; adjustmentsIn: number; adjustmentsOut: number; advance: number;
  totalDeductions: number; net: number; flags: string[];
};

export function computeSlip(i: SlipInput): Slip {
  const gross = grossOf(i.revision);
  const wd = Math.max(i.attendance.workingDays, 0);
  const perDay = wd > 0 ? gross / wd : 0;
  const notEmployedCut = Math.round(perDay * Math.max(wd - i.attendance.employedDays, 0));
  const unpaidCut = Math.round(perDay * i.attendance.unpaidDays);
  const recurring = sum(i.revision.deductions);
  const adjustmentsIn = i.adjustments.filter((a) => a.amount > 0).reduce((s, a) => s + a.amount, 0);
  const adjustmentsOut = i.adjustments.filter((a) => a.amount < 0).reduce((s, a) => s - a.amount, 0);
  const earned = gross - notEmployedCut;
  const totalDeductions = unpaidCut + recurring + adjustmentsOut + i.advanceInstallment;
  const net = earned + adjustmentsIn - totalDeductions;
  return { gross, notEmployedCut, earned, unpaidCut, recurring, adjustmentsIn, adjustmentsOut, advance: i.advanceInstallment, totalDeductions, net, flags: net < 0 ? ["Net pay is below zero. Check the unpaid days, adjustments and advance."] : [] };
}

// ---------- where a person is paid ----------

export const ACCOUNT_METHODS = ["BANK", "BKASH", "NAGAD", "CASH"] as const;
export type AccountMethod = (typeof ACCOUNT_METHODS)[number];
export const METHOD_LABEL: Record<AccountMethod, string> = { BANK: "Bank account", BKASH: "bKash", NAGAD: "Nagad", CASH: "Cash" };
export type AccountInput = { method: AccountMethod; bankName: string | null; branch: string | null; accountName: string; accountNumber: string };

const clean = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export function checkAccount(raw: { method?: unknown; bankName?: unknown; branch?: unknown; accountName?: unknown; accountNumber?: unknown }): { ok: true; value: AccountInput } | { ok: false; error: string } {
  if (!(ACCOUNT_METHODS as readonly string[]).includes(raw.method as string)) return { ok: false, error: "Choose how you want to be paid." };
  const method = raw.method as AccountMethod;
  const accountName = clean(raw.accountName, 80);
  if (accountName.length < 2) return { ok: false, error: "Enter the name on the account." };
  const accountNumber = clean(raw.accountNumber, 40);
  if (method === "CASH") return { ok: true, value: { method, bankName: null, branch: null, accountName, accountNumber: "" } };
  if (accountNumber.length < 3 || !/^[0-9A-Za-z +\-]+$/.test(accountNumber)) return { ok: false, error: "Enter the account or wallet number, using only letters, digits, spaces and dashes." };
  if (method === "BANK") {
    const bankName = clean(raw.bankName, 80);
    if (!bankName) return { ok: false, error: "Enter the bank's name." };
    return { ok: true, value: { method, bankName, branch: clean(raw.branch, 80) || null, accountName, accountNumber } };
  }
  const digits = accountNumber.replace(/\D/g, "");
  if (!/^(?:880|0)1[3-9]\d{8}$/.test(digits)) return { ok: false, error: `Enter the 11-digit mobile number of your ${METHOD_LABEL[method]} wallet.` };
  return { ok: true, value: { method, bankName: null, branch: null, accountName, accountNumber } };
}

/** "•••• 7890": enough for the person to recognise the account, not enough for a shoulder-surfer to use it. */
export function maskAccount(n: string): string {
  const s = n.replace(/[\s-]/g, "");
  if (!s) return "";
  return s.length <= 4 ? "•".repeat(s.length) : `•••• ${s.slice(-4)}`;
}

// ---------- salary advances ----------

export function checkAdvanceRequest(c: { amount: unknown; installments: unknown; reason: unknown; basic: number; hasOpen: boolean }): { ok: true; value: { amount: number; installments: number; reason: string } } | { ok: false; error: string } {
  if (c.hasOpen) return { ok: false, error: "You already have an advance that is waiting or still being repaid." };
  if (typeof c.amount !== "number" || !Number.isInteger(c.amount) || c.amount < ADVANCE_MIN) return { ok: false, error: `Ask for a whole number of taka, at least ${fmtMoney(ADVANCE_MIN)}.` };
  if (c.amount > c.basic * 3) return { ok: false, error: `An advance can be at most 3 months of basic salary (${fmtMoney(c.basic * 3)}).` };
  if (typeof c.installments !== "number" || !Number.isInteger(c.installments) || c.installments < 1 || c.installments > 12) return { ok: false, error: "Repay it in 1 to 12 monthly instalments." };
  const reason = typeof c.reason === "string" ? c.reason.trim() : "";
  if (reason.length < 5) return { ok: false, error: "Say what the advance is for." };
  if (reason.length > REASON_MAX) return { ok: false, error: `Keep the reason under ${REASON_MAX} characters.` };
  return { ok: true, value: { amount: c.amount, installments: c.installments, reason } };
}

/** What is taken from the next payslip: an equal share, rounded up, and whatever is left on the last one. */
export function advanceInstallment(a: { amount: number; installments: number; repaid: number }): number {
  const remaining = Math.max(a.amount - a.repaid, 0);
  return Math.min(remaining, Math.ceil(a.amount / Math.max(a.installments, 1)));
}

/** Nobody decides their own advance. HR decides employees' requests; an admin's or the owner's goes to a Super Admin. */
export function canDecideAdvance(c: { actorRole: Role; actorId: string; ownerRole: Role; ownerId: string; state: string }): { ok: true } | { ok: false; error: string } {
  if (c.state !== "REQUESTED") return { ok: false, error: "This request has already been answered." };
  if (c.actorId === c.ownerId) return { ok: false, error: "You cannot decide your own advance. Another admin has to." };
  if (c.actorRole === "SUPER_ADMIN") return { ok: true };
  if (c.actorRole === "ADMIN" && c.ownerRole === "EMPLOYEE") return { ok: true };
  return { ok: false, error: "Only a Super Admin can decide this request." };
}

// ---------- a payroll run ----------

export type PayrollAction = "approve" | "pay" | "reopen" | "delete";
export function payrollTransition(state: "DRAFT" | "APPROVED" | "PAID", action: PayrollAction, role: Role, c: { slips: number; flagged: number }): { ok: true; state: "DRAFT" | "APPROVED" | "PAID" | "DELETED" } | { ok: false; error: string } {
  if (role !== "ADMIN" && role !== "SUPER_ADMIN") return { ok: false, error: "Only HR or the Super Admin can work on payroll." };
  switch (action) {
    case "approve":
      if (role !== "SUPER_ADMIN") return { ok: false, error: "Only the Super Admin approves a payroll run." };
      if (state !== "DRAFT") return { ok: false, error: "Only a draft can be approved." };
      if (c.slips === 0) return { ok: false, error: "This run has no payslips." };
      if (c.flagged > 0) return { ok: false, error: `${c.flagged} payslip${c.flagged === 1 ? " needs" : "s need"} attention before this can be approved.` };
      return { ok: true, state: "APPROVED" };
    case "pay": return state === "APPROVED" ? { ok: true, state: "PAID" } : { ok: false, error: "Only an approved run can be marked paid." };
    case "reopen":
      if (role !== "SUPER_ADMIN") return { ok: false, error: "Only the Super Admin can reopen a run." };
      return state === "APPROVED" ? { ok: true, state: "DRAFT" } : { ok: false, error: "Only an approved run that is not yet paid can be reopened." };
    case "delete": return state === "DRAFT" ? { ok: true, state: "DELETED" } : { ok: false, error: "Only a draft can be deleted." };
  }
}
