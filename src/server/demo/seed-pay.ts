// Sample pay for the demo company: a salary for everyone, last year's increments, payment accounts, three payroll runs (two paid, one draft
// waiting for the Super Admin), a salary change and two advances waiting for an answer, and one advance being repaid.
// Part of seedDemo, so it is rebuilt with the rest of the sample data. Built with the same pure rules the app uses.
import type { Prisma, PrismaClient } from "@prisma/client";
import type { DateTime } from "luxon";
import { DEFAULT_POLICY } from "@/lib/hr-policy";
import { advanceInstallment, computeSlip, currentRevision, monthAttendance, workingDaysOf, type Adjustment, type Line } from "@/lib/salary";

export type PayPerson = { id: string; userId: string; name: string; title: string; role: "SUPER_ADMIN" | "ADMIN" | "EMPLOYEE"; start: DateTime };

const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
const dateOnly = (d: DateTime) => new Date(Date.UTC(d.year, d.month - 1, d.day));
const json = (v: unknown) => v as Prisma.InputJsonValue;

/** What the person was paid when they joined, from their title. */
function startingBasic(p: PayPerson): number {
  const t = p.title.toLowerCase();
  const band = p.role === "SUPER_ADMIN" ? 260000 : /head of|manager|lead/.test(t) ? 120000 : /senior/.test(t) ? 85000 : /engineer|designer|account executive|talent|finance|business/.test(t) ? 55000 : 38000;
  return Math.round((band * (0.94 + (hash(p.name) % 13) / 100)) / 500) * 500;
}

function packageOf(basic: number): { basic: number; earnings: Line[]; deductions: Line[] } {
  const earnings: Line[] = [{ name: "House rent", amount: Math.round(basic * 0.4) }, { name: "Medical", amount: Math.round(basic * 0.1) }, { name: "Conveyance", amount: 5000 }];
  const deductions: Line[] = [{ name: "Provident fund", amount: Math.round(basic * 0.1) }];
  if (basic >= 90000) deductions.push({ name: "Income tax", amount: Math.round(basic * 0.06) });
  return { basic, earnings, deductions };
}

type Rev = { id: string; effectiveFrom: string; state: "APPROVED"; basic: number; earnings: Line[]; deductions: Line[] };

export async function seedPay(client: PrismaClient, people: PayPerson[], today: DateTime): Promise<void> {
  const owner = people.find((p) => p.role === "SUPER_ADMIN")!;
  const hr = people.find((p) => p.name === "Rukhsana Parvin") ?? people.find((p) => p.role === "ADMIN")!;
  const byName = (n: string) => people.find((p) => p.name === n);
  const decidedAt = today.minus({ days: 20 }).toJSDate();

  // Salary history: a starting salary, then a yearly increment on 1 January for anyone who has been here over a year.
  const revs = new Map<string, Rev[]>();
  for (const p of people) {
    const list: Rev[] = [];
    const first = startingBasic(p);
    const hire = await client.salaryRevision.create({ data: { employeeId: p.id, effectiveFrom: dateOnly(p.start), ...packageOfData(first), kind: "HIRE", reason: "Offer letter", state: "APPROVED", proposedById: owner.userId, decidedById: owner.userId, decidedAt: dateOnly(p.start) }, select: { id: true } });
    list.push({ id: hire.id, effectiveFrom: p.start.toISODate()!, state: "APPROVED", ...packageOf(first) });
    const jan = today.startOf("year");
    if (p.start < jan.minus({ months: 6 })) {
      const raised = Math.round((first * (1.08 + (hash(p.name) % 8) / 100)) / 500) * 500;
      const inc = await client.salaryRevision.create({ data: { employeeId: p.id, effectiveFrom: dateOnly(jan), ...packageOfData(raised), kind: "INCREMENT", reason: "Annual review", state: "APPROVED", proposedById: p.userId === hr.userId ? owner.userId : hr.userId, decidedById: owner.userId, decidedAt: dateOnly(jan.minus({ days: 5 })) }, select: { id: true } });
      list.push({ id: inc.id, effectiveFrom: jan.toISODate()!, state: "APPROVED", ...packageOf(raised) });
    }
    revs.set(p.id, list);
  }

  // Two changes waiting for the Super Admin: one promotion and one increment, both proposed by HR.
  for (const [name, kind, pctUp, reason, ahead] of [["Tanvir Ahmed", "PROMOTION", 0.18, "Promoted to Head of Engineering after leading the client portal.", 30], ["Nusrat Jahan", "INCREMENT", 0.1, "Mid-year review: took over frontend lead on the client portal.", 30]] as const) {
    const p = byName(name); if (!p) continue;
    const cur = revs.get(p.id)!.at(-1)!;
    await client.salaryRevision.create({ data: { employeeId: p.id, effectiveFrom: dateOnly(today.plus({ days: ahead }).startOf("month")), ...packageOfData(Math.round((cur.basic * (1 + pctUp)) / 500) * 500), kind, reason, state: "PROPOSED", proposedById: hr.userId } });
  }

  // The demo's attendance covers the last 14 days. Fill in the rest of this month so "this month so far" is not mostly absences.
  const monthStart = today.startOf("month");
  const gapEnd = today.minus({ days: 14 });
  if (monthStart <= gapEnd) {
    const away = await client.leaveRequest.findMany({ where: { state: "APPROVED" }, select: { employeeId: true, startDate: true, endDate: true } });
    const rows: { employeeId: string; workDate: Date; checkInAt: Date; checkOutAt: Date }[] = [];
    for (let d = monthStart; d <= gapEnd; d = d.plus({ days: 1 })) {
      if (d.weekday === 5 || d.weekday === 6) continue; // Friday and Saturday
      const iso = d.toISODate()!;
      for (const p of people) {
        if (p.start > d) continue;
        if (away.some((l) => l.employeeId === p.id && l.startDate.toISOString().slice(0, 10) <= iso && iso <= l.endDate.toISOString().slice(0, 10))) continue;
        if (hash(p.name + iso) % 100 >= 94) continue; // the odd day missed
        rows.push({ employeeId: p.id, workDate: dateOnly(d), checkInAt: d.plus({ minutes: 8 * 60 + 48 + (hash(p.name + iso) % 56) }).toJSDate(), checkOutAt: d.plus({ minutes: 17 * 60 + 25 + (hash(iso + p.name) % 70) }).toJSDate() });
      }
    }
    if (rows.length) await client.attendance.createMany({ data: rows, skipDuplicates: true });
  }

  // Where people are paid: most confirmed, a few waiting for HR, a few not saved yet.
  let n = 0;
  for (const p of people) {
    n++;
    if (n % 11 === 0) continue; // nothing saved
    const wallet = n % 5 === 0;
    const number = String(1000000000 + (hash(p.name + "acct") % 8999999999)).slice(0, 10);
    await client.paymentAccount.create({
      data: {
        employeeId: p.id, method: wallet ? "BKASH" : "BANK", bankName: wallet ? null : ["City Bank", "Dutch-Bangla Bank", "BRAC Bank", "Islami Bank"][hash(p.name) % 4], branch: wallet ? null : ["Gulshan", "Dhanmondi", "Motijheel", "Banani"][hash(p.name) % 4],
        accountName: p.name, accountNumber: wallet ? `017${number.slice(0, 8)}` : number, ...(n % 7 === 0 ? {} : { verifiedAt: decidedAt, verifiedById: hr.userId }),
      },
    });
  }

  // A salary advance being repaid (two of six instalments done), and two waiting for an answer.
  const rafiq = byName("Rafiq Hasan");
  let rafiqAdvance: { id: string; amount: number; installments: number } | null = null;
  if (rafiq) {
    const a = await client.salaryAdvance.create({ data: { employeeId: rafiq.id, amount: 60000, installments: 6, repaid: 20000, reason: "Deposit for a flat near the office.", state: "APPROVED", decidedById: hr.userId, decidedAt: today.minus({ months: 3 }).toJSDate(), decisionNote: "Approved, repaid over six months." }, select: { id: true } });
    rafiqAdvance = { id: a.id, amount: 60000, installments: 6 };
  }
  const ask = byName("Maliha Chowdhury"); const askAdmin = byName("Sajid Reza");
  if (ask) await client.salaryAdvance.create({ data: { employeeId: ask.id, amount: 45000, installments: 3, reason: "Hospital bills for a family member.", state: "REQUESTED" } });
  if (askAdmin) await client.salaryAdvance.create({ data: { employeeId: askAdmin.id, amount: 30000, installments: 3, reason: "School fees for the new term.", state: "REQUESTED" } });

  // Three payroll runs: two months ago and before paid, last month a draft for the Super Admin to approve.
  const months = [3, 2, 1].map((back) => today.minus({ months: back }).startOf("month"));
  for (const [i, m] of months.entries()) {
    const month = m.toFormat("yyyy-LL");
    const days = workingDaysOf(month, DEFAULT_POLICY, new Set());
    const last = m.endOf("month").toISODate()!;
    const state = i < 2 ? "PAID" : "DRAFT";
    const slips: Prisma.PayslipUncheckedCreateWithoutRunInput[] = [];
    for (const p of people) {
      const rev = currentRevision(revs.get(p.id)!, last);
      if (!rev) continue;
      const absent = new Set<string>();
      if (hash(p.name + month) % 4 === 0) { const k = 1 + (hash(p.name) % 2); for (let x = 0; x < k; x++) absent.add(days[(hash(p.name + x) % Math.max(days.length - 1, 1))]); }
      const att = monthAttendance({ month, policy: DEFAULT_POLICY, holidays: new Set(), startDate: p.start.toISODate()!, endDate: null, presentDates: days.filter((d) => !absent.has(d)), leave: [], today: m.endOf("month").plus({ days: 1 }).toISODate()! });
      if (att.employedDays === 0) continue;
      const adjustments: Adjustment[] = i === 1 && hash(p.name) % 9 === 0 ? [{ label: "Eid bonus", kind: "BONUS", amount: Math.round(rev.basic / 2) }] : i === 0 && hash(p.name) % 13 === 0 ? [{ label: "Overtime", kind: "OVERTIME", amount: 4500 }] : [];
      const repay = rafiqAdvance && rafiq && p.id === rafiq.id ? advanceInstallment({ amount: rafiqAdvance.amount, installments: rafiqAdvance.installments, repaid: 0 }) : 0; // 10,000 a month, taken from all three runs
      const s = computeSlip({ revision: rev, attendance: { workingDays: att.workingDays, employedDays: att.employedDays, unpaidDays: att.absentDays + att.unpaidLeaveDays }, adjustments, advanceInstallment: repay });
      slips.push({
        employeeId: p.id, revisionId: rev.id, basic: rev.basic, earnings: json(rev.earnings), deductions: json(rev.deductions), adjustments: json(adjustments), gross: s.gross, notEmployedCut: s.notEmployedCut, unpaidCut: s.unpaidCut,
        advanceRepayment: s.advance, advanceId: s.advance > 0 && rafiqAdvance ? rafiqAdvance.id : null, totalDeductions: s.totalDeductions, net: s.net, workingDays: att.workingDays, employedDays: att.employedDays, presentDays: att.presentDays,
        paidLeaveDays: att.paidLeaveDays, unpaidLeaveDays: att.unpaidLeaveDays, absentDays: att.absentDays, flags: json(s.flags),
      });
    }
    await client.payrollRun.create({
      data: {
        month, workingDays: days.length, state, preparedById: hr.userId, ...(state === "PAID" ? { approvedById: owner.userId, approvedAt: m.plus({ months: 1, days: 3 }).toJSDate(), paidById: hr.userId, paidAt: m.plus({ months: 1, days: 6 }).toJSDate(), paymentRef: `BEFTN-${month.replace("-", "")}` } : {}),
        payslips: { create: slips },
      },
    });
  }
}

function packageOfData(basic: number) {
  const p = packageOf(basic);
  return { basic: p.basic, earnings: json(p.earnings), deductions: json(p.deductions) };
}
