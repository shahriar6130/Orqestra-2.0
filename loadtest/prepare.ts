// Prepares a load test (FR-M12-06). Owner: Person C.
//   DATABASE_URL=postgresql://.../orqestra_loadtest AUTH_SECRET=... npx tsx loadtest/prepare.ts [--users 300] [--dist .next]
// 1. Tops a DISPOSABLE database up to N active employees (refuses unless the database name ends in _loadtest).
// 2. Writes loadtest/.sessions.json: one signed session cookie per employee, plus the server-action id of
//    checkInAction read from the production build's manifest. The file holds secrets: it is git-ignored.
// Run the app with DEMO_ENABLED=0 and the same DATABASE_URL and AUTH_SECRET.
import { chmodSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { DateTime } from "luxon";
import { createClient } from "../src/server/db";
import { issueSession } from "../src/server/session";

const arg = (name: string, fallback: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};

async function main() {
  const url = process.env.DATABASE_URL;
  const secret = process.env.AUTH_SECRET;
  if (!url || !secret) throw new Error("Set DATABASE_URL and AUTH_SECRET");
  const dbName = new URL(url).pathname.slice(1);
  if (!dbName.endsWith("_loadtest")) throw new Error(`Refusing to write to "${dbName}": use a disposable database whose name ends in _loadtest`);
  const users = Number(arg("users", "300"));
  if (!Number.isInteger(users) || users < 1) throw new Error("--users must be a positive integer");
  const dist = arg("dist", ".next");

  const db = createClient(url);
  const existing = await db.employee.count({ where: { status: "ACTIVE" } });
  for (let i = existing; i < users; i += 1) {
    const n = String(i + 1).padStart(4, "0");
    await db.user.create({
      data: {
        email: `loadtest-${n}@example.invalid`,
        name: `Load Test ${n}`,
        role: "EMPLOYEE",
        employee: { create: { title: "Load test employee", startDate: new Date("2025-01-01") } },
      },
    });
  }
  const employees = await db.employee.findMany({ where: { status: "ACTIVE", user: { active: true, onboardingPending: false } }, take: users, select: { user: { select: { id: true, role: true, locale: true, authVersion: true } } } });
  if (employees.length !== users) throw new Error(`Expected ${users} eligible employees, found ${employees.length}`);
  const cookies: string[] = [];
  for (const { user } of employees) cookies.push(await issueSession(user, "real", secret, db));
  const admin = await db.user.findFirst({ where: { role: { in: ["ADMIN", "SUPER_ADMIN"] }, active: true, onboardingPending: false }, select: { id: true, role: true, locale: true, authVersion: true } });
  if (!admin) throw new Error("The database has no Admin or Owner to browse the agents page with");
  const adminCookie = await issueSession(admin, "real", secret, db);
  // A load test must not depend on the calendar: in this disposable database every day is a work day
  // and holidays are removed, so a run on a Friday or a public holiday still measures real check-ins.
  await db.orgPolicy.updateMany({ data: { weekendDays: [] } });
  await db.holiday.deleteMany({});
  // Today's check-ins from an earlier run would make every request a no-op "already checked in".
  const zone = (await db.orgPolicy.findFirst({ select: { timezone: true } }))?.timezone ?? "Asia/Dhaka";
  const today = DateTime.now().setZone(zone).toISODate();
  if (!today) throw new Error(`Invalid policy timezone: ${zone}`);
  const removed = await db.attendance.deleteMany({ where: { workDate: new Date(`${today}T00:00:00.000Z`) } });
  await db.$disconnect();

  const manifest = JSON.parse(readFileSync(path.join(dist, "server", "server-reference-manifest.json"), "utf8"));
  const checkIn = Object.entries(manifest.node as Record<string, { filename: string; exportedName: string }>).find(
    ([, v]) => v.filename.endsWith("attendance/actions.ts") && v.exportedName === "checkInAction",
  )?.[0];
  if (!checkIn) throw new Error("checkInAction not found in the build manifest. Run `npm run build` first");

  const sessionsPath = path.join("loadtest", ".sessions.json");
  writeFileSync(sessionsPath, JSON.stringify({ checkInAction: checkIn, cookies, adminCookie }), { mode: 0o600 });
  chmodSync(sessionsPath, 0o600);
  console.log(`Ready: ${cookies.length} sessions, ${existing < users ? users - existing : 0} employees added, ${removed.count} of today's check-ins cleared, action ${checkIn.slice(0, 8)}…`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
