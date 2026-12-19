// Issue #36: team leave analytics. Pure code: rows in, numbers out.
// Days are the working days stored on each request, counted in the month the leave starts.
export type LeaveFact = {
  employeeId: string; name: string; department: string | null; type: string;
  start: string; end: string; days: number; state: "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";
  createdAt: string; decidedAt: string | null;
};

export type LeaveAnalytics = {
  year: number;
  kpis: { pending: number; awayToday: number; approvedDays: number; approvalRate: number | null; avgDecisionHours: number | null; requests: number };
  byMonth: { month: number; days: number }[];
  byType: { type: string; days: number; share: number }[];
  byDepartment: { department: string; days: number; people: number }[];
  topTakers: { employeeId: string; name: string; days: number }[];
};

const round1 = (n: number) => Math.round(n * 10) / 10;

export function summariseLeave(rows: LeaveFact[], today: string, year = Number(today.slice(0, 4))): LeaveAnalytics {
  const inYear = rows.filter((r) => r.start.startsWith(`${year}-`));
  const approved = inYear.filter((r) => r.state === "APPROVED");
  const decided = inYear.filter((r) => r.state === "APPROVED" || r.state === "REJECTED");

  const byMonth = Array.from({ length: 12 }, (_, i) => ({ month: i + 1, days: 0 }));
  for (const r of approved) byMonth[Number(r.start.slice(5, 7)) - 1].days += r.days;
  for (const m of byMonth) m.days = round1(m.days);

  const sum = <K extends string>(key: (r: LeaveFact) => K) => {
    const m = new Map<K, number>();
    for (const r of approved) m.set(key(r), (m.get(key(r)) ?? 0) + r.days);
    return m;
  };
  const totalDays = approved.reduce((s, r) => s + r.days, 0);
  const byType = [...sum((r) => r.type)].map(([type, days]) => ({ type, days: round1(days), share: totalDays ? Math.round((days / totalDays) * 100) : 0 })).sort((a, b) => b.days - a.days || a.type.localeCompare(b.type));

  const deptDays = sum((r) => r.department ?? "No department");
  const deptPeople = new Map<string, Set<string>>();
  for (const r of approved) {
    const d = r.department ?? "No department";
    (deptPeople.get(d) ?? deptPeople.set(d, new Set()).get(d)!).add(r.employeeId);
  }
  const byDepartment = [...deptDays].map(([department, days]) => ({ department, days: round1(days), people: deptPeople.get(department)?.size ?? 0 })).sort((a, b) => b.days - a.days || a.department.localeCompare(b.department));

  const person = new Map<string, { name: string; days: number }>();
  for (const r of approved) person.set(r.employeeId, { name: r.name, days: (person.get(r.employeeId)?.days ?? 0) + r.days });
  const topTakers = [...person].map(([employeeId, v]) => ({ employeeId, name: v.name, days: round1(v.days) })).sort((a, b) => b.days - a.days || a.name.localeCompare(b.name)).slice(0, 5);

  const hours = decided.filter((r) => r.decidedAt).map((r) => (Date.parse(r.decidedAt!) - Date.parse(r.createdAt)) / 3_600_000).filter((h) => h >= 0);
  return {
    year,
    kpis: {
      pending: rows.filter((r) => r.state === "PENDING").length,
      awayToday: new Set(rows.filter((r) => r.state === "APPROVED" && r.start <= today && r.end >= today).map((r) => r.employeeId)).size,
      approvedDays: round1(totalDays),
      approvalRate: decided.length ? Math.round((approved.length / decided.length) * 100) : null,
      avgDecisionHours: hours.length ? round1(hours.reduce((s, h) => s + h, 0) / hours.length) : null,
      requests: inYear.length,
    },
    byMonth, byType, byDepartment, topTakers,
  };
}
