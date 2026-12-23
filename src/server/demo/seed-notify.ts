// A few notifications so the bell is not empty on the first visit to the demo. New ones appear as people use the app.
import type { PrismaClient } from "@prisma/client";

export async function seedNotifications(client: PrismaClient, people: { userId: string; role: string }[]): Promise<void> {
  const month = new Date(Date.now() - 31 * 86_400_000).toISOString().slice(0, 7);
  const ago = (h: number) => new Date(Date.now() - h * 3_600_000);
  const rows = people.flatMap((p) => {
    const mine = [{ kind: "salary", title: `Your payslip for ${month} is ready`, href: "/salary", createdAt: ago(30) }];
    if (p.role !== "EMPLOYEE") {
      mine.push({ kind: "leave", title: "Leave requests are waiting for your answer", href: "/leave/team", createdAt: ago(5) });
      mine.push({ kind: "salary", title: "Payroll for this month is waiting for approval", href: "/salary/payroll", createdAt: ago(3) });
    } else {
      mine.push({ kind: "task", title: "A teammate gave you a task. Accept or decline it.", href: "/tasks", createdAt: ago(4) });
    }
    return mine.map((n, i) => ({ ...n, userId: p.userId, dedupe: `seed:${i}` }));
  });
  await client.notification.createMany({ data: rows, skipDuplicates: true });
}
