import { describe, expect, it } from "vitest";
import { DEFAULT_POLICY } from "./hr-policy";
import {
  advanceInstallment, canDecideAdvance, checkAccount, maskAccount, canDecideRevision, canProposeRevision, checkAdjustment, checkAdvanceRequest, checkLines, checkPackage, computeSlip, currentRevision, fmtMoney, grossOf, incrementPercent,
  monthAttendance, netOf, payrollTransition, workingDaysOf, type RevisionFact,
} from "./salary";

const P = DEFAULT_POLICY; // Friday and Saturday are the weekend
const none = new Set<string>();

describe("money", () => {
  it("writes taka with the lakh grouping people read, and keeps a minus sign visible", () => {
    expect(fmtMoney(85000)).toBe("৳ 85,000");
    expect(fmtMoney(125000)).toBe("৳ 1,25,000");
    expect(fmtMoney(0)).toBe("৳ 0");
    expect(fmtMoney(-4500)).toBe("−৳ 4,500");
    expect(fmtMoney(1234567)).toBe("৳ 12,34,567");
  });
});

describe("lines of a package", () => {
  it("accepts a clean list and trims names", () => {
    expect(checkLines([{ name: "  House rent ", amount: 20000 }, { name: "Medical", amount: 5000 }])).toEqual({ ok: true, lines: [{ name: "House rent", amount: 20000 }, { name: "Medical", amount: 5000 }] });
    expect(checkLines(undefined)).toEqual({ ok: true, lines: [] });
    expect(checkLines([{ name: "", amount: 0 }, { name: "  ", amount: 0 }])).toEqual({ ok: true, lines: [] }); // untouched rows of a form are dropped
    expect(checkLines([{ name: "  ", amount: 5 }])).toEqual({ ok: false, error: expect.stringMatching(/name/i) }); // an amount with no name is a mistake, not a blank row
  });
  it("refuses bad amounts, long names, duplicates and too many lines", () => {
    expect(checkLines([{ name: "Rent", amount: -1 }]).ok).toBe(false);
    expect(checkLines([{ name: "Rent", amount: 1.5 }]).ok).toBe(false);
    expect(checkLines([{ name: "Rent", amount: "20000" }]).ok).toBe(false);
    expect(checkLines([{ name: "x".repeat(61), amount: 1 }]).ok).toBe(false);
    expect(checkLines([{ name: "Rent", amount: 1 }, { name: "rent", amount: 2 }])).toEqual({ ok: false, error: expect.stringMatching(/twice/i) });
    expect(checkLines(Array.from({ length: 13 }, (_, i) => ({ name: `L${i}`, amount: 1 }))).ok).toBe(false);
    expect(checkLines("nope").ok).toBe(false);
    expect(checkLines([{ name: "Huge", amount: 1e12 }]).ok).toBe(false);
  });
});

describe("a salary package", () => {
  const ok = { basic: 60000, earnings: [{ name: "House rent", amount: 24000 }, { name: "Medical", amount: 6000 }], deductions: [{ name: "Provident fund", amount: 6000 }], effectiveFrom: "2027-01-01", kind: "INCREMENT", reason: "Annual review" };
  it("adds up gross, recurring deductions and net", () => {
    const c = checkPackage(ok);
    expect(c.ok && c.value).toMatchObject({ basic: 60000, effectiveFrom: "2027-01-01", kind: "INCREMENT", reason: "Annual review" });
    expect(grossOf(ok)).toBe(90000);
    expect(netOf(ok)).toBe(84000);
  });
  it("refuses a missing or odd basic, a bad date or kind, and deductions above the gross", () => {
    expect(checkPackage({ ...ok, basic: 0 }).ok).toBe(false);
    expect(checkPackage({ ...ok, basic: 100.5 }).ok).toBe(false);
    expect(checkPackage({ ...ok, basic: "60000" }).ok).toBe(false);
    expect(checkPackage({ ...ok, effectiveFrom: "2027-02-30" }).ok).toBe(false);
    expect(checkPackage({ ...ok, effectiveFrom: "" }).ok).toBe(false);
    expect(checkPackage({ ...ok, kind: "BRIBE" }).ok).toBe(false);
    expect(checkPackage({ ...ok, deductions: [{ name: "Fine", amount: 95000 }] })).toEqual({ ok: false, error: expect.stringMatching(/more than the gross/i) });
    expect(checkPackage({ ...ok, reason: "x".repeat(501) }).ok).toBe(false);
  });
  it("measures an increment", () => {
    expect(incrementPercent(80000, 92000)).toBe(15);
    expect(incrementPercent(90000, 90000)).toBe(0);
    expect(incrementPercent(100000, 85000)).toBe(-15);
    expect(incrementPercent(0, 50000)).toBeNull();
  });
});

describe("which package applies, and who may change it", () => {
  const rev = (id: string, from: string, state: RevisionFact["state"], basic = 1): RevisionFact => ({ id, effectiveFrom: from, state, basic });
  it("is the latest approved package that has started", () => {
    const list = [rev("a", "2026-01-01", "APPROVED"), rev("b", "2026-07-01", "APPROVED"), rev("c", "2027-01-01", "APPROVED"), rev("d", "2026-09-01", "PROPOSED"), rev("e", "2026-10-01", "REJECTED")];
    expect(currentRevision(list, "2026-12-23")?.id).toBe("b");
    expect(currentRevision(list, "2027-01-01")?.id).toBe("c");
    expect(currentRevision(list, "2025-12-31")).toBeNull();
    expect(currentRevision([], "2026-12-23")).toBeNull();
  });
  it("HR proposes for employees (never for themselves or for admins); the Super Admin for anyone", () => {
    expect(canProposeRevision({ actorRole: "ADMIN", actorId: "h", targetRole: "EMPLOYEE", targetId: "e" })).toEqual({ ok: true, needsApproval: true });
    expect(canProposeRevision({ actorRole: "ADMIN", actorId: "h", targetRole: "EMPLOYEE", targetId: "h" }).ok).toBe(false);
    expect(canProposeRevision({ actorRole: "ADMIN", actorId: "h", targetRole: "ADMIN", targetId: "h2" }).ok).toBe(false);
    expect(canProposeRevision({ actorRole: "ADMIN", actorId: "h", targetRole: "SUPER_ADMIN", targetId: "s" }).ok).toBe(false);
    expect(canProposeRevision({ actorRole: "SUPER_ADMIN", actorId: "s", targetRole: "ADMIN", targetId: "h" })).toEqual({ ok: true, needsApproval: false });
    expect(canProposeRevision({ actorRole: "SUPER_ADMIN", actorId: "s", targetRole: "SUPER_ADMIN", targetId: "s" }).ok).toBe(true);
    expect(canProposeRevision({ actorRole: "EMPLOYEE", actorId: "e", targetRole: "EMPLOYEE", targetId: "e" }).ok).toBe(false);
  });
  it("only a Super Admin decides a proposal", () => {
    expect(canDecideRevision({ actorRole: "SUPER_ADMIN", state: "PROPOSED" })).toEqual({ ok: true });
    expect(canDecideRevision({ actorRole: "ADMIN", state: "PROPOSED" }).ok).toBe(false);
    expect(canDecideRevision({ actorRole: "SUPER_ADMIN", state: "APPROVED" }).ok).toBe(false);
  });
});

describe("the working days of a month", () => {
  it("skips Friday, Saturday and holidays", () => {
    const days = workingDaysOf("2026-12", P, new Set(["2026-12-16", "2026-12-25"]));
    expect(days).toHaveLength(22); // 23 Sun-Thu days in December 2026; the 16th is a weekday holiday, the 25th falls on a Friday anyway
    expect(days[0]).toBe("2026-12-01");
    expect(days).not.toContain("2026-12-04"); // a Friday
    expect(days).not.toContain("2026-12-16");
    expect(workingDaysOf("2027-02", P, none)).toHaveLength(20);
  });
});

describe("one person's month", () => {
  const month = "2026-12";
  const all = workingDaysOf(month, P, none);
  const base = { month, policy: P, holidays: none, startDate: "2020-01-01", endDate: null as string | null, presentDates: all, leave: [] as { start: string; end: string; paid: boolean }[], today: "2027-01-02" };

  it("a full month with everyone present", () => {
    expect(monthAttendance(base)).toEqual({ workingDays: 23, employedDays: 23, presentDays: 23, paidLeaveDays: 0, unpaidLeaveDays: 0, absentDays: 0 });
  });
  it("counts absence, paid leave and unpaid leave, and never counts a day twice", () => {
    const present = all.filter((d) => !["2026-12-02", "2026-12-03", "2026-12-06", "2026-12-07", "2026-12-08"].includes(d));
    const r = monthAttendance({ ...base, presentDates: present, leave: [{ start: "2026-12-02", end: "2026-12-03", paid: true }, { start: "2026-12-06", end: "2026-12-06", paid: false }] });
    expect(r).toMatchObject({ presentDays: 18, paidLeaveDays: 2, unpaidLeaveDays: 1, absentDays: 2 }); // the 7th and 8th had no check-in and no leave
    expect(r.presentDays + r.paidLeaveDays + r.unpaidLeaveDays + r.absentDays).toBe(r.employedDays);
    const worked = monthAttendance({ ...base, leave: [{ start: "2026-12-02", end: "2026-12-02", paid: false }] });
    expect(worked.unpaidLeaveDays).toBe(0); // they came in that day, so it is a worked day
  });
  it("only finished days can be missed: not today, not tomorrow", () => {
    const upToNinth = all.filter((d) => d <= "2026-12-09");
    const r = monthAttendance({ ...base, presentDates: upToNinth, today: "2026-12-10" }); // it is the 10th and nobody has checked in yet
    expect(r.absentDays).toBe(0);
    expect(r.presentDays).toBe(upToNinth.length);
    expect(monthAttendance({ ...base, presentDates: upToNinth.slice(1), today: "2026-12-10" }).absentDays).toBe(1); // the 1st really was missed
  });
  it("a joiner or leaver is paid only for the days they were employed", () => {
    const joined = monthAttendance({ ...base, startDate: "2026-12-14", presentDates: all.filter((d) => d >= "2026-12-14") });
    expect(joined).toMatchObject({ workingDays: 23, employedDays: 14, absentDays: 0 });
    const left = monthAttendance({ ...base, endDate: "2026-12-10", presentDates: all.filter((d) => d <= "2026-12-10") });
    expect(left.employedDays).toBe(all.filter((d) => d <= "2026-12-10").length);
    expect(monthAttendance({ ...base, startDate: "2027-01-05" }).employedDays).toBe(0);
    expect(monthAttendance({ ...base, endDate: "2026-11-30" }).employedDays).toBe(0);
  });
  it("a holiday is neither a working day nor an absence", () => {
    const hol = new Set(["2026-12-16"]);
    const days = workingDaysOf(month, P, hol);
    expect(monthAttendance({ ...base, holidays: hol, presentDates: days })).toMatchObject({ workingDays: 22, absentDays: 0 });
  });
});

describe("a payslip", () => {
  const rev = { basic: 60000, earnings: [{ name: "House rent", amount: 24000 }, { name: "Medical", amount: 6000 }], deductions: [{ name: "Provident fund", amount: 6000 }, { name: "Income tax", amount: 1500 }] };
  const att = { workingDays: 20, employedDays: 20, unpaidDays: 0 };
  const slip = (o: Partial<Parameters<typeof computeSlip>[0]> = {}) => computeSlip({ revision: rev, attendance: att, adjustments: [], advanceInstallment: 0, ...o });

  it("a normal month: package less the recurring deductions", () => {
    expect(slip()).toMatchObject({ gross: 90000, earned: 90000, notEmployedCut: 0, unpaidCut: 0, recurring: 7500, adjustmentsIn: 0, adjustmentsOut: 0, advance: 0, totalDeductions: 7500, net: 82500, flags: [] });
  });
  it("takes a day's pay for each unpaid or absent day (gross divided by the working days)", () => {
    const s = slip({ attendance: { ...att, unpaidDays: 3 } });
    expect(s.unpaidCut).toBe(13500); // 90,000 / 20 = 4,500 a day
    expect(s.net).toBe(82500 - 13500);
  });
  it("pays a joiner only for the days employed", () => {
    const s = slip({ attendance: { workingDays: 20, employedDays: 10, unpaidDays: 0 } });
    expect(s.notEmployedCut).toBe(45000);
    expect(s.earned).toBe(45000);
    expect(s.net).toBe(45000 - 7500);
  });
  it("adds bonuses and takes off deductions and an advance instalment", () => {
    const s = slip({ adjustments: [{ label: "Eid bonus", kind: "BONUS", amount: 60000 }, { label: "Late fine", kind: "DEDUCTION", amount: -500 }, { label: "Overtime", kind: "OVERTIME", amount: 2500 }], advanceInstallment: 10000 });
    expect(s).toMatchObject({ adjustmentsIn: 62500, adjustmentsOut: 500, advance: 10000, totalDeductions: 7500 + 500 + 10000 });
    expect(s.net).toBe(90000 + 62500 - (7500 + 500 + 10000));
  });
  it("rounds to whole taka and flags a pay that goes below zero", () => {
    const odd = computeSlip({ revision: { basic: 10001, earnings: [], deductions: [] }, attendance: { workingDays: 22, employedDays: 22, unpaidDays: 1 }, adjustments: [], advanceInstallment: 0 });
    expect(Number.isInteger(odd.net) && Number.isInteger(odd.unpaidCut)).toBe(true);
    expect(odd.unpaidCut).toBe(455);
    const broke = slip({ attendance: { ...att, unpaidDays: 20 }, advanceInstallment: 5000 });
    expect(broke.net).toBeLessThan(0);
    expect(broke.flags).toEqual([expect.stringMatching(/below zero/i)]);
  });
  it("a month with no working days does not divide by zero", () => {
    const s = slip({ attendance: { workingDays: 0, employedDays: 0, unpaidDays: 0 } });
    expect(Number.isFinite(s.net)).toBe(true);
  });
});

describe("adjustments", () => {
  it("need a label, a kind and a whole, non-zero amount with the right sign", () => {
    expect(checkAdjustment({ label: " Eid bonus ", kind: "BONUS", amount: 50000 })).toEqual({ ok: true, value: { label: "Eid bonus", kind: "BONUS", amount: 50000 } });
    expect(checkAdjustment({ label: "Fine", kind: "DEDUCTION", amount: 500 })).toEqual({ ok: true, value: { label: "Fine", kind: "DEDUCTION", amount: -500 } }); // a deduction is always negative
    expect(checkAdjustment({ label: "Bonus", kind: "BONUS", amount: -5 }).ok).toBe(false);
    expect(checkAdjustment({ label: "", kind: "BONUS", amount: 5 }).ok).toBe(false);
    expect(checkAdjustment({ label: "Bonus", kind: "BONUS", amount: 0 }).ok).toBe(false);
    expect(checkAdjustment({ label: "Bonus", kind: "BONUS", amount: 1.5 }).ok).toBe(false);
    expect(checkAdjustment({ label: "Bonus", kind: "GIFT", amount: 5 }).ok).toBe(false);
    expect(checkAdjustment({ label: "Bonus", kind: "BONUS", amount: 99_000_000 }).ok).toBe(false);
  });
});

describe("salary advances", () => {
  const ask = (o: Partial<Parameters<typeof checkAdvanceRequest>[0]> = {}) => checkAdvanceRequest({ amount: 60000, installments: 6, reason: "Medical bills for my mother", basic: 50000, hasOpen: false, ...o });
  it("is limited to three months of basic, 1 to 12 instalments, a reason, and one at a time", () => {
    expect(ask()).toEqual({ ok: true, value: { amount: 60000, installments: 6, reason: "Medical bills for my mother" } });
    expect(ask({ amount: 150000 }).ok).toBe(true);
    expect(ask({ amount: 150001 })).toEqual({ ok: false, error: expect.stringMatching(/3 months/i) });
    expect(ask({ amount: 500 }).ok).toBe(false);
    expect(ask({ amount: 1000.5 }).ok).toBe(false);
    expect(ask({ installments: 0 }).ok).toBe(false);
    expect(ask({ installments: 13 }).ok).toBe(false);
    expect(ask({ reason: "no" }).ok).toBe(false);
    expect(ask({ hasOpen: true })).toEqual({ ok: false, error: expect.stringMatching(/already have/i) });
  });
  it("is repaid in equal instalments, the last one taking what is left", () => {
    expect(advanceInstallment({ amount: 100000, installments: 3, repaid: 0 })).toBe(33334);
    expect(advanceInstallment({ amount: 100000, installments: 3, repaid: 33334 })).toBe(33334);
    expect(advanceInstallment({ amount: 100000, installments: 3, repaid: 66668 })).toBe(33332);
    expect(advanceInstallment({ amount: 100000, installments: 3, repaid: 100000 })).toBe(0);
    expect(advanceInstallment({ amount: 100000, installments: 1, repaid: 0 })).toBe(100000);
  });
});

describe("a payment account", () => {
  const bank = { method: "BANK", bankName: " Dutch-Bangla Bank ", branch: "Gulshan", accountName: " Tanvir Ahmed ", accountNumber: "1234 5678-90" };
  it("accepts a bank account, a mobile wallet or cash, and trims", () => {
    expect(checkAccount(bank)).toEqual({ ok: true, value: { method: "BANK", bankName: "Dutch-Bangla Bank", branch: "Gulshan", accountName: "Tanvir Ahmed", accountNumber: "1234 5678-90" } });
    expect(checkAccount({ method: "BKASH", accountName: "Tanvir Ahmed", accountNumber: "01712345678" })).toEqual({ ok: true, value: { method: "BKASH", bankName: null, branch: null, accountName: "Tanvir Ahmed", accountNumber: "01712345678" } });
    expect(checkAccount({ method: "CASH", accountName: "Tanvir Ahmed", accountNumber: "" })).toEqual({ ok: true, value: { method: "CASH", bankName: null, branch: null, accountName: "Tanvir Ahmed", accountNumber: "" } });
  });
  it("refuses what cannot be paid into", () => {
    expect(checkAccount({ ...bank, method: "CHEQUE" }).ok).toBe(false);
    expect(checkAccount({ ...bank, bankName: "" })).toEqual({ ok: false, error: expect.stringMatching(/bank/i) });
    expect(checkAccount({ ...bank, accountName: "A" }).ok).toBe(false);
    expect(checkAccount({ ...bank, accountNumber: "12" }).ok).toBe(false);
    expect(checkAccount({ ...bank, accountNumber: "12<script>34" }).ok).toBe(false);
    expect(checkAccount({ method: "NAGAD", accountName: "Tanvir Ahmed", accountNumber: "0171234" }).ok).toBe(false); // a wallet number is an 11-digit mobile number
    expect(checkAccount({ method: "BKASH", accountName: "Tanvir Ahmed", accountNumber: "+8801712345678" }).ok).toBe(true);
  });
  it("shows only the last four characters", () => {
    expect(maskAccount("1234 5678-90")).toBe("•••• 7890");
    expect(maskAccount("")).toBe("");
    expect(maskAccount("123")).toBe("•••");
  });
});

describe("who answers an advance", () => {
  const c = (o: Partial<Parameters<typeof canDecideAdvance>[0]> = {}) => canDecideAdvance({ actorRole: "ADMIN", actorId: "h", ownerRole: "EMPLOYEE", ownerId: "e", state: "REQUESTED", ...o });
  it("HR answers an employee; a Super Admin answers anyone else's; nobody answers their own", () => {
    expect(c()).toEqual({ ok: true });
    expect(c({ actorRole: "SUPER_ADMIN", actorId: "s" })).toEqual({ ok: true });
    expect(c({ ownerRole: "ADMIN", ownerId: "h2" }).ok).toBe(false);
    expect(c({ actorRole: "SUPER_ADMIN", actorId: "s", ownerRole: "ADMIN", ownerId: "h2" })).toEqual({ ok: true });
    expect(c({ ownerId: "h" }).ok).toBe(false);
    expect(c({ actorRole: "SUPER_ADMIN", actorId: "s", ownerRole: "SUPER_ADMIN", ownerId: "s" }).ok).toBe(false);
    expect(c({ actorRole: "EMPLOYEE", actorId: "x" }).ok).toBe(false);
    expect(c({ state: "APPROVED" }).ok).toBe(false);
  });
});

describe("a payroll run", () => {
  it("is prepared by HR, approved by the Super Admin, then paid; only the Super Admin reopens it", () => {
    const t = (state: "DRAFT" | "APPROVED" | "PAID", action: Parameters<typeof payrollTransition>[1], role: "ADMIN" | "SUPER_ADMIN" | "EMPLOYEE", c: Partial<Parameters<typeof payrollTransition>[3]> = {}) => payrollTransition(state, action, role, { slips: 5, flagged: 0, ...c });
    expect(t("DRAFT", "approve", "SUPER_ADMIN")).toEqual({ ok: true, state: "APPROVED" });
    expect(t("DRAFT", "approve", "ADMIN").ok).toBe(false);
    expect(t("DRAFT", "approve", "SUPER_ADMIN", { slips: 0 })).toEqual({ ok: false, error: expect.stringMatching(/no payslips/i) });
    expect(t("DRAFT", "approve", "SUPER_ADMIN", { flagged: 2 })).toEqual({ ok: false, error: expect.stringMatching(/2 payslips need attention/i) });
    expect(t("APPROVED", "pay", "ADMIN")).toEqual({ ok: true, state: "PAID" });
    expect(t("APPROVED", "pay", "SUPER_ADMIN")).toEqual({ ok: true, state: "PAID" });
    expect(t("DRAFT", "pay", "ADMIN").ok).toBe(false);
    expect(t("APPROVED", "reopen", "SUPER_ADMIN")).toEqual({ ok: true, state: "DRAFT" });
    expect(t("APPROVED", "reopen", "ADMIN").ok).toBe(false);
    expect(t("PAID", "reopen", "SUPER_ADMIN").ok).toBe(false);
    expect(t("PAID", "approve", "SUPER_ADMIN").ok).toBe(false);
    expect(t("DRAFT", "delete", "ADMIN")).toEqual({ ok: true, state: "DELETED" });
    expect(t("APPROVED", "delete", "ADMIN").ok).toBe(false);
    expect(t("PAID", "delete", "SUPER_ADMIN").ok).toBe(false);
    expect(t("DRAFT", "approve", "EMPLOYEE").ok).toBe(false);
  });
});
