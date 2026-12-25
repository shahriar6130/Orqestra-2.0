import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@prisma/client";

// Who hears about what, against a real (disposable, local) PostgreSQL.
vi.mock("server-only", () => ({}));
const url = process.env.TEST_DATABASE_URL;
const local = url && ["127.0.0.1", "localhost"].includes(new URL(url).hostname);

describe.skipIf(!local)("notifications on a disposable database", () => {
  let db: PrismaClient;
  let N: typeof import("./notifications");
  let R: typeof import("./notify-rules");
  let Rem: typeof import("./reminders");
  const tag = Math.random().toString(36).slice(2, 7);
  const id = {} as Record<"boss" | "lead" | "ela" | "other", string>;
  const make = async (key: keyof typeof id, role: "SUPER_ADMIN" | "ADMIN" | "EMPLOYEE") => {
    id[key] = (await db.user.create({ data: { name: `${key} ${tag}`, email: `${crypto.randomUUID()}@test.invalid`, role } })).id;
  };

  beforeAll(async () => {
    vi.stubEnv("DATABASE_URL", url!);
    // A saved local setup (storage/.office-database) wins over DATABASE_URL: never write unless this really is the disposable one.
    if ((await import("@/server/database-config")).databaseUrl() !== url) throw new Error("Refusing to run: the app would use a different database than TEST_DATABASE_URL. Set STORAGE_DIR to an empty folder.");
    db = (await import("@/server/db")).db as unknown as PrismaClient;
    N = await import("./notifications"); R = await import("./notify-rules"); Rem = await import("./reminders");
    await make("boss", "SUPER_ADMIN"); await make("lead", "EMPLOYEE"); await make("ela", "EMPLOYEE"); await make("other", "EMPLOYEE");
  });
  afterAll(async () => { await db.workTask.deleteMany({ where: { assignerId: { in: Object.values(id) } } }); await db.user.deleteMany({ where: { id: { in: Object.values(id) } } }); });

  it("tells the assignee about a task, but not the person who made it, and never twice", async () => {
    const t = await db.workTask.create({ data: { title: `Write report ${tag}`, description: "x", assignerId: id.lead, assigneeId: id.ela, state: "ACTIVE", dueOn: new Date(Date.now() - 86_400_000) } });
    await R.notifyFromEvent({ actorId: id.lead, verb: "task.assigned", subjectType: "WorkTask", subjectId: t.id, meta: {} });
    await R.notifyFromEvent({ actorId: id.lead, verb: "task.assigned", subjectType: "WorkTask", subjectId: t.id, meta: {} });
    expect((await N.listNotifications(id.ela)).filter((n) => n.title.includes(`Write report ${tag}`))).toHaveLength(1);
    expect(await N.listNotifications(id.lead)).toHaveLength(0);
    expect(await N.listNotifications(id.other)).toHaveLength(0);
  });
  it("sends a reminder once a day for work that is overdue", async () => {
    await Rem.runReminders(); await Rem.runReminders();
    const mine = (await N.listNotifications(id.ela)).filter((n) => n.kind === "reminder");
    expect(mine).toHaveLength(1);
    expect(mine[0]!.title).toMatch(/^Overdue/);
  });
  it("marks one or all as read, only for the owner", async () => {
    const [first] = await N.listNotifications(id.ela);
    await N.markRead(id.other, first!.id);
    expect(await N.unreadNotificationCount(id.ela)).toBe(2);
    await N.markRead(id.ela);
    expect(await N.unreadNotificationCount(id.ela)).toBe(0);
  });
});
