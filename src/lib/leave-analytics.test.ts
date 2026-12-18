import { describe, expect, it } from "vitest";
import { summariseLeave, type LeaveFact } from "./leave-analytics";

const f = (o: Partial<LeaveFact>): LeaveFact => ({ employeeId: "e1", name: "Nadia", department: "IT", type: "Annual", start: "2026-03-10", end: "2026-03-12", days: 3, state: "APPROVED", createdAt: "2026-03-01T00:00:00Z", decidedAt: "2026-03-01T06:00:00Z", ...o });

describe("leave analytics (issue #36)", () => {
  const rows = [
    f({}),
    f({ employeeId: "e2", name: "Rafiq", department: "Sales", type: "Sick", start: "2026-03-20", end: "2026-03-20", days: 1, decidedAt: "2026-03-01T12:00:00Z" }),
    f({ employeeId: "e2", name: "Rafiq", department: "Sales", start: "2026-12-17", end: "2026-12-18", days: 2, createdAt: "2026-12-01T00:00:00Z", decidedAt: "2026-12-02T00:00:00Z" }),
    f({ employeeId: "e3", name: "Mim", department: null, start: "2026-05-04", end: "2026-05-05", days: 2, state: "REJECTED", decidedAt: "2026-05-01T02:00:00Z", createdAt: "2026-05-01T00:00:00Z" }),
    f({ employeeId: "e1", start: "2027-01-05", end: "2027-01-05", days: 1, state: "PENDING", decidedAt: null }),
    f({ employeeId: "e4", name: "Old", start: "2025-06-01", end: "2025-06-02", days: 2 }),
  ];
  const a = summariseLeave(rows, "2026-12-17");

  it("counts approved days by month, type, department and person for the year only", () => {
    expect(a.byMonth[2].days).toBe(4);
    expect(a.byMonth[11].days).toBe(2);
    expect(a.byMonth.reduce((s, m) => s + m.days, 0)).toBe(6);
    expect(a.byType).toEqual([{ type: "Annual", days: 5, share: 83 }, { type: "Sick", days: 1, share: 17 }]);
    expect(a.byDepartment).toEqual([{ department: "IT", days: 3, people: 1 }, { department: "Sales", days: 3, people: 1 }]);
    expect(a.topTakers.map((t) => [t.name, t.days])).toEqual([["Nadia", 3], ["Rafiq", 3]]);
  });

  it("computes the headline numbers", () => {
    expect(a.kpis).toMatchObject({ pending: 1, awayToday: 1, approvedDays: 6, requests: 4 });
    expect(a.kpis.approvalRate).toBe(75);
    expect(a.kpis.avgDecisionHours).toBe(11); // (6 + 12 + 24 + 2) / 4 hours
  });

  it("handles an empty year without dividing by zero", () => {
    const e = summariseLeave([], "2026-01-01");
    expect(e.kpis).toMatchObject({ approvedDays: 0, approvalRate: null, avgDecisionHours: null });
    expect(e.byType).toEqual([]);
    expect(e.byMonth).toHaveLength(12);
  });
});
