import type { Prisma } from "@prisma/client";
import { DateTime } from "luxon";

/** Synthetic, positive and negative records for all six reference queries. Use only in a disposable database. */
export async function seedCompileFixtures(db: Prisma.TransactionClient, now: Date) {
  const suffix = crypto.randomUUID();
  const today = DateTime.fromJSDate(now, { zone: "Asia/Dhaka" }).toISODate();
  if (!today) throw new Error("A valid fixture date is required.");
  const day = new Date(`${today}T00:00:00.000Z`);
  const old = new Date(now.getTime() - 3 * 86_400_000);
  const boundary = new Date(now.getTime() - 2 * 86_400_000);
  const stale = new Date(now.getTime() - 8 * 86_400_000);
  const user = await db.user.create({ data: { email: `compile-fixture-${suffix}@test.invalid`, name: "Compile fixture" } });
  const other = await db.user.create({ data: { email: `compile-other-${suffix}@test.invalid`, name: "Compile fixture other" } });
  const employee = await db.employee.create({ data: { userId: user.id, title: "Fixture", startDate: day } });
  const otherEmployee = await db.employee.create({ data: { userId: other.id, title: "Fixture", startDate: day } });
  const late = await db.attendance.create({ data: { employeeId: employee.id, workDate: day, late: true, checkInAt: now } });
  await db.attendance.create({ data: { employeeId: otherEmployee.id, workDate: day, late: false, checkInAt: now, checkOutAt: now } });
  const leaveType = await db.leaveType.create({ data: { name: `Compile fixture ${suffix}`, annualDays: 20 } });
  const leave = (state: "PENDING" | "APPROVED", days: number, createdAt: Date) => ({ employeeId: employee.id, typeId: leaveType.id, startDate: day, endDate: day, days, state, createdAt });
  const pending = await db.leaveRequest.create({ data: leave("PENDING", 1, old) });
  await db.leaveRequest.create({ data: leave("PENDING", 1, boundary) });
  const approved = await db.leaveRequest.create({ data: leave("APPROVED", 6, old) });
  await db.leaveRequest.create({ data: leave("APPROVED", 5, old) });
  const exit = await db.exitCase.create({ data: { employeeId: employee.id, reasonCode: "fixture", lastWorkingDay: day } });
  const handover = await db.exitTask.create({ data: { caseId: exit.id, kind: "HANDOVER", title: "Unaccepted fixture" } });
  await db.exitTask.create({ data: { caseId: exit.id, kind: "HANDOVER", title: "Accepted fixture", successorAcceptedAt: now } });
  const job = await db.job.create({ data: { title: "Compile fixture", description: "Synthetic fixture", criteria: [] } });
  const candidate = await db.candidate.create({ data: { email: `compile-candidate-${suffix}@test.invalid`, name: "Fixture" } });
  const candidate2 = await db.candidate.create({ data: { email: `compile-candidate2-${suffix}@test.invalid`, name: "Fixture other" } });
  const interview = await db.application.create({ data: { jobId: job.id, candidateId: candidate.id, stage: "INTERVIEW", stageChangedAt: stale } });
  await db.application.create({ data: { jobId: job.id, candidateId: candidate2.id, stage: "INTERVIEW", stageChangedAt: now } });
  return { handover: handover.id, "pending-leave": pending.id, late: late.id, interviews: interview.id, "missing-checkout": late.id, "long-approved-leave": approved.id };
}
