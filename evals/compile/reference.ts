import type { Prisma } from "@prisma/client";
import { DateTime } from "luxon";
import { addWorkingDays, type Policy } from "@/lib/hr-policy";
import type { Reference } from "./cases";

/** Direct Prisma queries for the expected rules, independent of the catalog filter builder. */
export async function referenceIds(client: Prisma.TransactionClient, reference: Reference, instant: Date, policy: Policy, holidays: Set<string>) {
  const now = DateTime.fromJSDate(instant, { zone: policy.timezone });
  const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
  const date = now.toISODate()!;
  const select = { id: true } as const;
  const orderBy = { id: "asc" } as const;
  const queries = {
    handover: () => client.exitTask.findMany({
      where: {
        kind: "HANDOVER", state: "OPEN", successorAcceptedAt: null,
        case: { lastWorkingDay: { gte: day(date), lte: day(addWorkingDays(date, 5, policy, holidays)) } },
      }, select, orderBy,
    }),
    "pending-leave": () => client.leaveRequest.findMany({
      where: { state: "PENDING", createdAt: { lt: new Date(instant.getTime() - 2 * 86_400_000) } }, select, orderBy,
    }),
    late: () => client.attendance.findMany({ where: { late: true, workDate: day(date) }, select, orderBy }),
    interviews: () => client.application.findMany({
      where: { stage: "INTERVIEW", stageChangedAt: { lt: new Date(instant.getTime() - 7 * 86_400_000) } }, select, orderBy,
    }),
    "missing-checkout": () => client.attendance.findMany({ where: { workDate: day(date), checkOutAt: null }, select, orderBy }),
    "long-approved-leave": () => client.leaveRequest.findMany({ where: { state: "APPROVED", days: { gt: 5 } }, select, orderBy }),
  };
  return (await queries[reference]()).map(({ id }) => id);
}
