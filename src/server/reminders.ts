// Daily nudges: work due today or tomorrow, and a leave request that has waited two days. Each is created once per
// person per day (the dedupe key), so running it more often never repeats a reminder.
import { db } from "@/server/db";
import { notify, pruneNotifications } from "@/server/notifications";

const day = (d: Date) => d.toISOString().slice(0, 10);

export async function runReminders(now = new Date()): Promise<{ tasks: number; leave: number; pruned: number }> {
  const today = new Date(`${day(now)}T00:00:00Z`);
  const tomorrow = new Date(today.getTime() + 86_400_000);
  const due = await db.workTask.findMany({ where: { state: "ACTIVE", dueOn: { lte: tomorrow } }, select: { id: true, title: true, assigneeId: true, dueOn: true }, take: 500 });
  for (const t of due) {
    const overdue = t.dueOn! < today;
    await notify([t.assigneeId], { kind: "reminder", title: overdue ? `Overdue: ${t.title}` : t.dueOn!.getTime() === today.getTime() ? `Due today: ${t.title}` : `Due tomorrow: ${t.title}`, href: `/tasks/${t.id}`, dedupe: `due:${t.id}:${day(now)}`, email: !overdue });
  }
  const waiting = await db.leaveRequest.findMany({ where: { state: "PENDING", createdAt: { lte: new Date(now.getTime() - 2 * 86_400_000) } }, select: { id: true, days: true, employee: { select: { user: { select: { name: true } }, manager: { select: { userId: true } } } } }, take: 200 });
  const admins = (await db.user.findMany({ where: { active: true, role: { in: ["ADMIN", "SUPER_ADMIN"] } }, select: { id: true } })).map((u) => u.id);
  for (const r of waiting) await notify([r.employee.manager?.userId, ...admins].filter((x): x is string => Boolean(x)), { kind: "reminder", title: `Still waiting: ${r.employee.user.name}'s leave request (${r.days} day${r.days === 1 ? "" : "s"})`, href: "/leave/team", dedupe: `leave-wait:${r.id}:${day(now)}` });
  return { tasks: due.length, leave: waiting.length, pruned: await pruneNotifications() };
}
