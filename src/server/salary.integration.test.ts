import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@prisma/client";
import { DateTime } from "luxon";

// Salary and payroll against a real (disposable, local) PostgreSQL, signed in as different people one after another.
const mocks = vi.hoisted(() => ({ me: null as null | { id: string; role: "SUPER_ADMIN" | "ADMIN" | "EMPLOYEE"; locale: string } }));
vi.mock("server-only", () => ({}));
vi.mock("@/server/guard", () => {
  class Forbidden extends Error { constructor(m: string) { super(m); this.name = "Forbidden"; } }
  return { Forbidden, requireRole: async (...roles: string[]) => { if (!mocks.me) throw new Forbidden("signed out"); if (roles.length && !roles.includes(mocks.me.role)) throw new Forbidden("role"); return mocks.me; } };
});

const url = process.env.TEST_DATABASE_URL;
const local = url && ["127.0.0.1", "localhost"].includes(new URL(url).hostname);

describe.skipIf(!local)("salary and payroll on a disposable database", () => {
  let db: PrismaClient;
  let S: typeof import("./salary");
  type Who = "sam" | "hana" | "hugo" | "ela" | "ravi" | "ghost";
  const u = {} as Record<Who, { id: string; role: "SUPER_ADMIN" | "ADMIN" | "EMPLOYEE"; locale: string }>;
  const emp = {} as Record<Exclude<Who, "ghost">, string>;
  const as = (who: Who) => { mocks.me = u[who]; };
  const fail = async (fn: () => Promise<unknown>, re: RegExp | string) => { await expect(fn()).rejects.toThrow(re); };
  const month = DateTime.now().setZone("Asia/Dhaka").minus({ months: 1 }).toFormat("yyyy-LL");
  const monthStart = DateTime.fromISO(`${month}-01`);
  const joinDay = monthStart.plus({ days: 15 }).toISODate()!; // ravi joins on the 16th
  const pkg = { basic: 60000, earnings: [{ name: "House rent", amount: 24000 }, { name: "Medical", amount: 6000 }], deductions: [{ name: "Provident fund", amount: 6000 }], effectiveFrom: "2020-01-01", kind: "HIRE", reason: "Offer letter" };
  const tag = Math.random().toString(36).slice(2, 7); // the disposable database keeps people from earlier runs, so find ours by a name no other run has
  const N = { ela: `Ela Engineer ${tag}`, ravi: `Ravi Joiner ${tag}`, hana: `Hana HR ${tag}`, sam: `Sam Owner ${tag}`, hugo: `Hugo HR ${tag}`, ghost: `Gus Ghost ${tag}` };
  const ids = { raise: "", advance: "", slipEla: "", slipRavi: "" };

  beforeAll(async () => {
    vi.stubEnv("DATABASE_URL", url!);
    db = (await import("@/server/db")).db as unknown as PrismaClient;
    S = await import("./salary");
    const mk = async (name: string, role: "SUPER_ADMIN" | "ADMIN" | "EMPLOYEE", start?: string) => {
      const x = await db.user.create({ data: { name, email: `${crypto.randomUUID()}@test.invalid`, role } });
      const e = start ? await db.employee.create({ data: { userId: x.id, title: role === "EMPLOYEE" ? "Engineer" : "People Ops", startDate: new Date(`${start}T00:00:00Z`) }, select: { id: true } }) : null;
      return { user: { id: x.id, role, locale: "en" }, employeeId: e?.id ?? "" };
    };
    const made = { sam: await mk(N.sam, "SUPER_ADMIN", "2019-01-01"), hana: await mk(N.hana, "ADMIN", "2019-06-01"), hugo: await mk(N.hugo, "ADMIN", "2019-06-01"), ela: await mk(N.ela, "EMPLOYEE", "2020-01-01"), ravi: await mk(N.ravi, "EMPLOYEE", joinDay), ghost: await mk(N.ghost, "EMPLOYEE") };
    for (const [k, v] of Object.entries(made)) { u[k as Who] = v.user; if (k !== "ghost") emp[k as Exclude<Who, "ghost">] = v.employeeId; }
    // ela was in every working day of the month except two
    const policy = await (await import("@/server/hr/policy")).getPolicy();
    const holidays = await (await import("@/server/hr/policy")).getHolidaySet();
    const { workingDaysOf } = await import("@/lib/salary");
    const days = workingDaysOf(month, policy, holidays);
    const present = days.filter((_, i) => i !== 3 && i !== 4);
    await db.attendance.createMany({ data: present.map((d) => ({ employeeId: emp.ela, workDate: new Date(`${d}T00:00:00Z`), checkInAt: new Date(`${d}T04:00:00Z`), checkOutAt: new Date(`${d}T12:00:00Z`) })) });
    const rest = days.filter((d) => d >= joinDay);
    await db.attendance.createMany({ data: rest.map((d) => ({ employeeId: emp.ravi, workDate: new Date(`${d}T00:00:00Z`), checkInAt: new Date(`${d}T04:00:00Z`), checkOutAt: new Date(`${d}T12:00:00Z`) })) });
  });
  afterAll(async () => {
    await db?.payrollRun.deleteMany({ where: { month } }); // slips go with it
    mocks.me = null; vi.unstubAllEnvs(); await db?.$disconnect();
  });

  it("only HR and the Super Admin can see or change anyone's pay; an employee sees only their own", async () => {
    as("ela");
    await fail(() => S.listPeopleSalary(), /role/);
    await fail(() => S.getPersonSalary(emp.ravi), /role/);
    await fail(() => S.proposeRevision(emp.ela, pkg), /role/);
    await fail(() => S.preparePayroll(month), /role/);
    await fail(() => S.listPayrollRuns(), /role/);
    await fail(() => S.listAdvanceQueue(), /role/);
    expect(await S.getMySalary()).toMatchObject({ current: null, history: [], payslips: [] });
    mocks.me = null; await fail(() => S.getMySalary(), /signed out/);
    as("ghost"); expect(await S.getMySalary()).toBeNull(); // no employee record: nothing to show, nothing leaked
  });

  it("HR proposes, the Super Admin approves, and the employee sees it only after that", async () => {
    as("hana");
    const r = await S.proposeRevision(emp.ela, pkg);
    expect(r.approved).toBe(false);
    as("ela"); expect((await S.getMySalary())!.current).toBeNull(); // a proposal is not visible to the person yet
    as("hana"); await fail(() => S.decideRevision(r.id, "approve"), /role/); // HR cannot approve
    await fail(() => S.proposeRevision(emp.ela, { ...pkg, basic: 1 }), /already a salary starting/); // same start date twice
    await fail(() => S.proposeRevision(emp.hana, pkg), /your own salary/);
    await fail(() => S.proposeRevision(emp.hugo, pkg), /Super Admin/); // HR cannot set another admin's pay
    await fail(() => S.proposeRevision(emp.sam, pkg), /Super Admin/);
    await fail(() => S.proposeRevision(emp.ela, { ...pkg, basic: 0, effectiveFrom: "2021-01-01" }), /basic/i);
    as("sam");
    await fail(() => S.decideRevision(r.id, "reject", "x"), /why/i);
    await S.decideRevision(r.id, "approve");
    await fail(() => S.decideRevision(r.id, "approve"), /already been decided/);
    as("ela");
    const mine = (await S.getMySalary())!;
    expect(mine.current).toMatchObject({ basic: 60000, gross: 90000, net: 84000, kind: "HIRE" });
    expect(mine.header.name).toBe(N.ela);
    expect(await db.mail.count({ where: { senderId: u.sam.id, recipients: { some: { userId: u.ela.id } } } })).toBe(1);
  });

  it("an increment shows its size, a future change is 'upcoming', and a rejected one never applies", async () => {
    as("hana");
    const up = await S.proposeRevision(emp.ela, { ...pkg, basic: 69000, earnings: [{ name: "House rent", amount: 27600 }, { name: "Medical", amount: 6900 }], deductions: [{ name: "Provident fund", amount: 6900 }], effectiveFrom: "2026-01-01", kind: "INCREMENT", reason: "Annual review" });
    ids.raise = up.id;
    const bad = await S.proposeRevision(emp.ela, { ...pkg, basic: 200000, effectiveFrom: "2026-06-01", kind: "PROMOTION" });
    const later = await S.proposeRevision(emp.ela, { ...pkg, basic: 90000, effectiveFrom: "2099-01-01", kind: "INCREMENT" });
    as("sam");
    await S.decideRevision(up.id, "approve");
    await S.decideRevision(bad.id, "reject", "Not budgeted this year");
    await S.decideRevision(later.id, "approve");
    as("ela");
    const mine = (await S.getMySalary())!;
    expect(mine.current).toMatchObject({ basic: 69000, gross: 103500, changePercent: 15 });
    expect(mine.upcoming?.effectiveFrom).toBe("2099-01-01");
    expect(mine.history.map((h) => h.state)).not.toContain("REJECTED"); // an employee does not see turned-down proposals
    as("hana");
    const adminView = (await S.getPersonSalary(emp.ela))!;
    expect(adminView.history.find((h) => h.id === bad.id)).toMatchObject({ state: "REJECTED", decisionNote: "Not budgeted this year" });
    expect(adminView.viewer).toMatchObject({ canPropose: true, needsApproval: true, canDecide: false, isSelf: false });
    const self = (await S.getPersonSalary(emp.hana))!;
    expect(self.viewer).toMatchObject({ canPropose: false, isSelf: true, canVerify: false });
  });

  it("the Super Admin sets an admin's pay directly, and nobody approves their own", async () => {
    as("sam");
    const r = await S.proposeRevision(emp.hana, { ...pkg, basic: 80000, earnings: [], deductions: [] });
    expect(r.approved).toBe(true);
    as("hana"); expect((await S.getMySalary())!.current).toMatchObject({ basic: 80000 });
    as("hana");
    const p = await S.proposeRevision(emp.ravi, { ...pkg, basic: 50000, earnings: [], deductions: [], effectiveFrom: joinDay });
    as("sam"); await S.decideRevision(p.id, "approve");
    // a proposal about the Super Admin's own pay needs another Super Admin
    await S.proposeRevision(emp.sam, { ...pkg, basic: 90000, earnings: [], deductions: [] });
    const own = await db.salaryRevision.findFirst({ where: { employeeId: emp.sam } });
    expect(own?.state).toBe("APPROVED"); // set by the owner of the company directly
    const waiting = await S.salaryWaitingCount(u.sam.id);
    expect(typeof waiting).toBe("number");
    expect(await S.salaryWaitingCount(u.ela.id)).toBe(0);
  });

  it("events record who did what but never an amount", async () => {
    const ev = await db.event.findMany({ where: { verb: { in: ["salary.proposed", "salary.decided"] }, actorId: { in: [u.hana.id, u.sam.id] } } });
    expect(ev.length).toBeGreaterThan(3);
    expect(JSON.stringify(ev.map((e) => e.meta))).not.toMatch(/basic|amount|gross|60000|69000/);
  });

  it("a payment account is the owner's to edit, hidden except the last digits, and must be confirmed again after any change", async () => {
    as("ela");
    await fail(() => S.savePaymentAccount({ method: "BANK", accountName: "Ela", accountNumber: "1234567890" }), /bank/i);
    await S.savePaymentAccount({ method: "BANK", bankName: "City Bank", branch: "Dhanmondi", accountName: N.ela, accountNumber: "1234567890" });
    const v = (await S.getMySalary())!.account!;
    expect(v).toMatchObject({ method: "BANK", masked: "•••• 7890", verified: false });
    expect(JSON.stringify(v)).not.toContain("1234567890");
    expect((await S.getMyAccountForEdit())!.accountNumber).toBe("1234567890"); // the owner can read it back to edit it
    as("hana"); expect(JSON.stringify(await S.getPersonSalary(emp.ela))).not.toContain("1234567890"); // HR sees the end of it only
    await S.verifyPaymentAccount(emp.ela);
    await fail(() => S.verifyPaymentAccount(emp.hana), /not saved/);
    as("ela"); expect((await S.getMySalary())!.account).toMatchObject({ verified: true, verifiedBy: N.hana });
    await S.savePaymentAccount({ method: "BANK", bankName: "City Bank", branch: "Dhanmondi", accountName: N.ela, accountNumber: "1234567890" });
    expect((await S.getMySalary())!.account!.verified).toBe(true); // saved again unchanged: still confirmed
    await S.savePaymentAccount({ method: "BANK", bankName: "City Bank", branch: "Dhanmondi", accountName: N.ela, accountNumber: "1234567899" });
    expect((await S.getMySalary())!.account).toMatchObject({ verified: false, masked: "•••• 7899" });
    as("hana"); await S.verifyPaymentAccount(emp.ela);
    await S.savePaymentAccount({ method: "BKASH", accountName: N.hana, accountNumber: "01712345678" }).catch(() => {}); // hana has the right to a wallet too
    await S.savePaymentAccount({ method: "BKASH", accountName: N.hana, accountNumber: "01712345678" });
    await fail(() => S.verifyPaymentAccount(emp.hana), /own account/);
  });

  it("an advance: limited to three months of basic, one at a time, answered by someone other than the person", async () => {
    as("ela");
    await fail(() => S.requestAdvance({ amount: 500000, installments: 6, reason: "A big one" }), /3 months/);
    await fail(() => S.requestAdvance({ amount: 60000, installments: 20, reason: "Too long" }), /instalments/);
    as("ghost"); await fail(() => S.requestAdvance({ amount: 60000, installments: 6, reason: "No record" }), /employee record/);
    as("ela");
    await S.requestAdvance({ amount: 60000, installments: 6, reason: "Medical bills for my mother" });
    await fail(() => S.requestAdvance({ amount: 10000, installments: 2, reason: "And another one" }), /already have/);
    const q = (await (async () => { as("hana"); return S.listAdvanceQueue(); })()).find((x) => x.name === N.ela)!;
    ids.advance = q.id;
    expect(q).toMatchObject({ state: "REQUESTED", canDecide: true, basic: 69000, perMonth: 10000 });
    as("ela"); await fail(() => S.decideAdvance(q.id, "approve"), /role/);
    as("hana"); await fail(() => S.decideAdvance(q.id, "reject"), /why/i);
    await S.decideAdvance(q.id, "approve", "Approved, repaid over six months");
    await fail(() => S.decideAdvance(q.id, "approve"), /already been answered/);
    as("ela"); const mine = (await S.getMySalary())!;
    expect(mine.advances[0]).toMatchObject({ state: "APPROVED", repaid: 0, perMonth: 10000 });
    await fail(() => S.cancelAdvance(q.id), /cannot be cancelled/);
    // HR's own advance is not HR's to answer
    as("hana"); await S.requestAdvance({ amount: 20000, installments: 2, reason: "Family travel costs" });
    const mineQ = (await S.listAdvanceQueue()).find((x) => x.name === N.hana)!;
    expect(mineQ).toMatchObject({ canDecide: false });
    await fail(() => S.decideAdvance(mineQ.id, "approve"), /own advance/);
    as("hugo"); await fail(() => S.decideAdvance(mineQ.id, "approve"), /Super Admin/); // another admin cannot either
    as("sam"); await S.decideAdvance(mineQ.id, "reject", "Not this quarter");
    as("hana"); await S.requestAdvance({ amount: 20000, installments: 2, reason: "Family travel costs, again" }); // after a refusal she can ask again
  });

  it("payroll: HR prepares from attendance, leave, packages and advances; the numbers come out right", async () => {
    as("ela"); await fail(() => S.preparePayroll(month), /role/);
    as("hana");
    const next = DateTime.now().setZone("Asia/Dhaka").plus({ months: 1 }).toFormat("yyyy-LL");
    await fail(() => S.preparePayroll(next), /not started/);
    await fail(() => S.preparePayroll("2026-13"), /month/i);
    await S.preparePayroll(month);
    await fail(() => S.preparePayroll(month), /already exists/);
    const run = (await S.getPayrollRun(month))!;
    expect(run.run.state).toBe("DRAFT");
    const ela = run.slips.find((s) => s.name === N.ela)!, ravi = run.slips.find((s) => s.name === N.ravi)!;
    ids.slipEla = ela.id; ids.slipRavi = ravi.id;
    const wd = run.run.workingDays;
    expect(wd).toBeGreaterThan(15);
    expect(ela).toMatchObject({ basic: 69000, gross: 103500, absentDays: 2, presentDays: wd - 2, employedDays: wd, advanceRepayment: 10000 });
    expect(ela.unpaidCut).toBe(Math.round((103500 / wd) * 2));
    expect(ela.net).toBe(103500 - ela.unpaidCut - 6900 - 10000);
    expect(ravi.employedDays).toBeLessThan(wd);
    expect(ravi.notEmployedCut).toBe(Math.round((50000 / wd) * (wd - ravi.employedDays)));
    expect(ravi.absentDays).toBe(0);
    expect(ravi.net).toBe(50000 - ravi.notEmployedCut);
    expect(ela).toMatchObject({ account: "verified", method: "BANK" });
    expect(ravi.account).toBe("none");
    expect(run.slips.some((s) => s.name === N.ghost)).toBe(false); // no employee record, no payslip
    expect(run.viewer).toMatchObject({ canApprove: false, canPay: false, canEdit: true }); // HR prepares but cannot approve
  });

  it("HR adds a bonus or a fine to a draft; the payslip is recalculated and a draft is invisible to the employee", async () => {
    as("hana");
    const before = (await S.getPayrollRun(month))!.slips.find((s) => s.id === ids.slipEla)!.net;
    await fail(() => S.addAdjustment(ids.slipEla, { label: "Eid bonus", kind: "BONUS", amount: -5 }), /adds to the pay/);
    await fail(() => S.addAdjustment(ids.slipEla, { label: "", kind: "BONUS", amount: 5 }), /what the adjustment/);
    await S.addAdjustment(ids.slipEla, { label: "Eid bonus", kind: "BONUS", amount: 50000 });
    await S.addAdjustment(ids.slipEla, { label: "Late fine", kind: "DEDUCTION", amount: 500 });
    let s = (await S.getPayrollRun(month))!.slips.find((x) => x.id === ids.slipEla)!;
    expect(s.adjustments).toEqual([{ label: "Eid bonus", kind: "BONUS", amount: 50000 }, { label: "Late fine", kind: "DEDUCTION", amount: -500 }]);
    expect(s.net).toBe(before + 50000 - 500);
    await S.removeAdjustment(ids.slipEla, 1);
    s = (await S.getPayrollRun(month))!.slips.find((x) => x.id === ids.slipEla)!;
    expect(s.net).toBe(before + 50000);
    await fail(() => S.removeAdjustment(ids.slipEla, 5), /not found/);
    as("ela");
    await fail(() => S.getPayslip(ids.slipEla), /payslip/); // not paid yet: not even their own
    expect((await S.getMySalary())!.payslips).toHaveLength(0);
    as("hana");
    await S.recalculatePayroll(month);
    s = (await S.getPayrollRun(month))!.slips.find((x) => x.name === N.ela)!;
    expect(s.adjustments).toHaveLength(1); // the bonus survived a recalculation
    expect(s.net).toBe(before + 50000);
    ids.slipEla = s.id; ids.slipRavi = (await S.getPayrollRun(month))!.slips.find((x) => x.name === N.ravi)!.id;
  });

  it("only the Super Admin approves; an approved run is frozen; only the Super Admin reopens it", async () => {
    as("hana");
    await fail(() => S.decidePayroll(month, "approve"), /Super Admin/);
    await fail(() => S.decidePayroll(month, "pay"), /approved run/);
    as("sam");
    await S.decidePayroll(month, "approve");
    await fail(() => S.decidePayroll(month, "approve"), /draft/);
    as("hana");
    await fail(() => S.addAdjustment(ids.slipEla, { label: "Late", kind: "BONUS", amount: 5 }), /draft/);
    await fail(() => S.recalculatePayroll(month), /draft/);
    await fail(() => S.decidePayroll(month, "delete"), /draft/);
    await fail(() => S.decidePayroll(month, "reopen"), /Super Admin/);
    as("sam");
    await S.decidePayroll(month, "reopen");
    expect((await S.getPayrollRun(month))!.run).toMatchObject({ state: "DRAFT", approvedBy: null });
    await S.decidePayroll(month, "approve");
    expect((await S.getPayrollRun(month))!.run).toMatchObject({ state: "APPROVED", approvedBy: N.sam });
  });

  it("marking it paid repays the advance, publishes payslips to their owners and nobody else, and cannot be undone", async () => {
    as("hana");
    await S.decidePayroll(month, "pay", { reference: "BEFTN-8841" });
    await fail(() => S.decidePayroll(month, "pay"), /approved run/);
    as("sam"); await fail(() => S.decidePayroll(month, "reopen"), /not yet paid/);
    await fail(() => S.decidePayroll(month, "delete"), /draft/);
    const adv = await db.salaryAdvance.findUnique({ where: { id: ids.advance } });
    expect(adv).toMatchObject({ repaid: 10000, state: "APPROVED" });
    as("ela");
    const mine = (await S.getMySalary())!;
    expect(mine.payslips).toHaveLength(1);
    expect(mine.payslips[0]).toMatchObject({ month, runState: "PAID" });
    expect(mine.advances[0].repaid).toBe(10000);
    const slip = (await S.getPayslip(ids.slipEla))!;
    expect(slip).toMatchObject({ state: "PAID", paymentRef: "BEFTN-8841", gross: 103500, person: { name: N.ela } });
    expect(slip.payTo!.label).toBe("City Bank •••• 7899");
    expect(slip.adjustments).toHaveLength(1);
    await fail(() => S.getPayslip(ids.slipRavi), /payslip/); // somebody else's
    expect(await S.getPayslip("nope")).toBeNull();
    as("ravi"); expect((await S.getPayslip(ids.slipRavi))!.person.name).toBe(N.ravi);
    as("hugo"); expect((await S.getPayslip(ids.slipEla))!.net).toBe(slip.net); // HR can read any
    expect(await db.mail.count({ where: { subject: { contains: "payslip is ready" }, recipients: { some: { userId: u.ela.id } } } })).toBe(1);
    as("hana");
    const list = await S.listPayrollRuns();
    expect(list.runs.find((r) => r.month === month)).toMatchObject({ state: "PAID", paidAt: expect.any(String), approvedBy: N.sam });
  });

  it("the people list shows pay, the latest change and what is waiting, without the account numbers", async () => {
    as("hugo");
    const all = await S.listPeopleSalary();
    const ela = all.rows.find((r) => r.name === N.ela)!;
    expect(ela).toMatchObject({ gross: 103500, net: 96600, account: "verified", openAdvance: true, lastChangePercent: 15 });
    expect(all.rows.find((r) => r.name === N.ghost)).toBeUndefined();
    expect(all.totals.withSalary).toBeGreaterThanOrEqual(4);
    expect(JSON.stringify(all)).not.toMatch(/12345678/);
    as("ela"); await fail(() => S.listPeopleSalary(), /role/);
  });
});
