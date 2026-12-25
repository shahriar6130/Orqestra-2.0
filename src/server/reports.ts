// Reports for HR and the Super Admin: one function per report returns plain rows, and the same rows become the
// on-screen table, the CSV and the PDF. Money is whole taka.
import { fmtMoney } from "@/lib/salary";
import { db } from "@/server/db";
import { requireRole } from "@/server/guard";
import { monthFacts } from "@/server/salary";
import type { Col } from "@/server/pdf";

export const REPORTS = ["attendance", "leave", "hiring", "payroll", "headcount"] as const;
export type ReportKind = (typeof REPORTS)[number];
export const REPORT_LABEL: Record<ReportKind, { title: string; about: string; period: "month" | "year" | "none" }> = {
  attendance: { title: "Attendance", about: "Days present, late, on leave and absent for each person in a month.", period: "month" },
  leave: { title: "Leave", about: "Approved leave days by type for each person in a year, and requests still waiting.", period: "year" },
  hiring: { title: "Hiring funnel", about: "Applications by stage for each job, with offers and hires.", period: "none" },
  payroll: { title: "Payroll", about: "Gross pay, deductions and net pay for each person in a month.", period: "month" },
  headcount: { title: "Headcount", about: "People by department and role, and how many joined or left this year.", period: "none" },
};
export type Report = { kind: ReportKind; title: string; subtitle: string; cols: Col[]; rows: string[][]; csv: string[][] };

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const YEAR = /^\d{4}$/;
const nowMonth = () => new Date().toISOString().slice(0, 7);
export const cleanMonth = (m?: string | null) => (m && MONTH.test(m) ? m : nowMonth());
export const cleanYear = (y?: string | null) => (y && YEAR.test(y) ? y : String(new Date().getUTCFullYear()));
const n = (x: number) => String(x);

export async function buildReport(kind: ReportKind, opts: { month?: string | null; year?: string | null } = {}): Promise<Report> {
  await requireRole("ADMIN", "SUPER_ADMIN");
  if (kind === "attendance") return attendance(cleanMonth(opts.month));
  if (kind === "leave") return leave(cleanYear(opts.year));
  if (kind === "hiring") return hiring();
  if (kind === "headcount") return headcount();
  return payroll(cleanMonth(opts.month));
}

const people = () => db.employee.findMany({ where: { user: { active: true } }, orderBy: { user: { name: "asc" } }, select: { id: true, startDate: true, endDate: true, title: true, user: { select: { name: true, role: true } }, department: { select: { name: true } } } });

async function attendance(month: string): Promise<Report> {
  const emps = await people();
  const { result } = await monthFacts(month, emps);
  const first = new Date(`${month}-01T00:00:00Z`); const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0));
  const late = await db.attendance.groupBy({ by: ["employeeId"], where: { workDate: { gte: first, lte: last }, late: true }, _count: { _all: true } });
  const lateBy = new Map(late.map((l) => [l.employeeId, l._count._all]));
  const rows = emps.map((e) => { const a = result.get(e.id)!; return [e.user.name, e.department?.name ?? "", n(a.employedDays), n(a.presentDays), n(lateBy.get(e.id) ?? 0), n(a.paidLeaveDays + a.unpaidLeaveDays), n(a.absentDays)]; });
  const total = (i: number) => n(rows.reduce((s, r) => s + Number(r[i]), 0));
  const cols: Col[] = [{ header: "Name", width: 3 }, { header: "Department", width: 2.4 }, { header: "Working days", width: 1.5, align: "right" }, { header: "Present", width: 1.2, align: "right" }, { header: "Late", width: 1, align: "right" }, { header: "On leave", width: 1.2, align: "right" }, { header: "Absent", width: 1.1, align: "right" }];
  return { kind: "attendance", title: "Attendance", subtitle: month, cols, rows: [...rows, ["Total", "", total(2), total(3), total(4), total(5), total(6)]], csv: [cols.map((c) => c.header), ...rows] };
}

async function leave(year: string): Promise<Report> {
  const from = new Date(`${year}-01-01T00:00:00Z`); const to = new Date(`${year}-12-31T00:00:00Z`);
  const [types, reqs, emps] = await Promise.all([
    db.leaveType.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.leaveRequest.findMany({ where: { startDate: { gte: from, lte: to }, state: { in: ["APPROVED", "PENDING"] } }, select: { employeeId: true, typeId: true, days: true, state: true } }),
    people(),
  ]);
  const rows = emps.map((e) => {
    const mine = reqs.filter((r) => r.employeeId === e.id);
    const per = types.map((t) => mine.filter((r) => r.typeId === t.id && r.state === "APPROVED").reduce((s, r) => s + r.days, 0));
    return [e.user.name, e.department?.name ?? "", ...per.map(n), n(per.reduce((s, x) => s + x, 0)), n(mine.filter((r) => r.state === "PENDING").length)];
  });
  const cols: Col[] = [{ header: "Name", width: 3 }, { header: "Department", width: 2.2 }, ...types.map((t) => ({ header: t.name, width: 1.4, align: "right" as const })), { header: "Total days", width: 1.3, align: "right" }, { header: "Waiting", width: 1.1, align: "right" }];
  const sum = (i: number) => n(rows.reduce((s, r) => s + Number(r[i]), 0));
  return { kind: "leave", title: "Leave", subtitle: `Year ${year}, approved days`, cols, rows: [...rows, ["Total", "", ...cols.slice(2).map((_, i) => sum(i + 2))]], csv: [cols.map((c) => c.header), ...rows] };
}

async function hiring(): Promise<Report> {
  const [jobs, apps] = await Promise.all([
    db.job.findMany({ orderBy: { createdAt: "desc" }, select: { id: true, title: true, department: true, status: true } }),
    db.application.groupBy({ by: ["jobId", "stage"], _count: { _all: true } }),
  ]);
  const count = (jobId: string, stage: string) => apps.find((a) => a.jobId === jobId && a.stage === stage)?._count._all ?? 0;
  const stages = ["APPLIED", "SCREEN", "INTERVIEW", "OFFER", "HIRED", "REJECTED"];
  const rows = jobs.map((j) => { const per = stages.map((s) => count(j.id, s)); return [j.title, j.status, ...per.map(n), n(per.reduce((a, b) => a + b, 0))]; });
  const cols: Col[] = [{ header: "Job", width: 3.4 }, { header: "Status", width: 1.3 }, ...["Applied", "Screen", "Interview", "Offer", "Hired", "Rejected"].map((h) => ({ header: h, width: 1.2, align: "right" as const })), { header: "All", width: 1, align: "right" }];
  const sum = (i: number) => n(rows.reduce((s, r) => s + Number(r[i]), 0));
  return { kind: "hiring", title: "Hiring funnel", subtitle: `As of ${new Date().toISOString().slice(0, 10)}`, cols, rows: [...rows, ["Total", "", ...cols.slice(2).map((_, i) => sum(i + 2))]], csv: [cols.map((c) => c.header), ...rows] };
}

async function headcount(): Promise<Report> {
  const emps = await people();
  const year = new Date().getUTCFullYear();
  const by = new Map<string, { staff: number; admins: number; joined: number; left: number }>();
  for (const e of emps) {
    const k = e.department?.name ?? "No department";
    const r = by.get(k) ?? { staff: 0, admins: 0, joined: 0, left: 0 };
    r.staff++; if (e.user.role !== "EMPLOYEE") r.admins++;
    if (e.startDate.getUTCFullYear() === year) r.joined++;
    if (e.endDate && e.endDate.getUTCFullYear() === year) r.left++;
    by.set(k, r);
  }
  const rows = [...by.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([k, r]) => [k, n(r.staff), n(r.staff - r.admins), n(r.admins), n(r.joined), n(r.left)]);
  const sum = (i: number) => n(rows.reduce((s, r) => s + Number(r[i]), 0));
  const cols: Col[] = [{ header: "Department", width: 3.4 }, { header: "People", width: 1.2, align: "right" }, { header: "Employees", width: 1.4, align: "right" }, { header: "HR and admins", width: 1.6, align: "right" }, { header: `Joined ${year}`, width: 1.4, align: "right" }, { header: `Left ${year}`, width: 1.3, align: "right" }];
  return { kind: "headcount", title: "Headcount", subtitle: `Active people, ${new Date().toISOString().slice(0, 10)}`, cols, rows: [...rows, ["Total", sum(1), sum(2), sum(3), sum(4), sum(5)]], csv: [cols.map((c) => c.header), ...rows] };
}

async function payroll(month: string): Promise<Report> {
  const run = await db.payrollRun.findUnique({ where: { month }, select: { state: true, payslips: { orderBy: { employee: { user: { name: "asc" } } }, select: { gross: true, totalDeductions: true, net: true, employee: { select: { title: true, user: { select: { name: true } }, department: { select: { name: true } } } } } } } });
  const slips = run?.payslips ?? [];
  const rows = slips.map((s) => [s.employee.user.name, s.employee.department?.name ?? "", fmtMoney(s.gross), fmtMoney(s.totalDeductions), fmtMoney(s.net)]);
  const sum = (k: "gross" | "totalDeductions" | "net") => fmtMoney(slips.reduce((t, s) => t + s[k], 0));
  const cols: Col[] = [{ header: "Name", width: 3 }, { header: "Department", width: 2.2 }, { header: "Gross", width: 1.6, align: "right" }, { header: "Deductions", width: 1.6, align: "right" }, { header: "Net pay", width: 1.6, align: "right" }];
  const csvRows = slips.map((s) => [s.employee.user.name, s.employee.department?.name ?? "", String(s.gross), String(s.totalDeductions), String(s.net)]);
  return { kind: "payroll", title: "Payroll", subtitle: `${month}${run ? `, run is ${run.state.toLowerCase()}` : ", no payroll run for this month yet"}`, cols, rows: slips.length ? [...rows, ["Total", "", sum("gross"), sum("totalDeductions"), sum("net")]] : [], csv: [cols.map((c) => c.header), ...csvRows] };
}

export async function reportPdf(r: Report, company: string): Promise<Uint8Array> {
  const { Doc } = await import("@/server/pdf");
  const d = await Doc.create({ title: `${r.title} ${r.subtitle}`, footer: `${company}  |  ${r.title} report, generated ${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC` });
  d.letterhead(company, "Report");
  d.title(r.title, r.subtitle);
  if (r.rows.length) d.table(r.cols, r.rows, { totals: true }); else d.paragraph("There is nothing to report for this period.", { muted: true });
  return d.bytes();
}
