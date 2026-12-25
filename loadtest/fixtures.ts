// Seed only a new, local disposable *_loadtest database, in two stages:
//   npx tsx --require ./scripts/server-only-stub.cjs loadtest/fixtures.ts init
//   npx tsx --require ./scripts/server-only-stub.cjs loadtest/prepare.ts --users 300
//   npx tsx --require ./scripts/server-only-stub.cjs loadtest/fixtures.ts agents
import { createClient } from "../src/server/db";
import { LEAVE_CHASER_SPEC } from "../src/server/ai/providers/fixtures";

const rawUrl = process.env.DATABASE_URL;
if (!rawUrl) throw new Error("Set DATABASE_URL to a new local disposable *_loadtest database");
const url = new URL(rawUrl);
if (!["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) || !url.pathname.slice(1).endsWith("_loadtest")) {
  throw new Error("Fixtures require a local disposable database whose name ends in _loadtest");
}
const stage = process.argv[2];
if (stage !== "init" && stage !== "agents") throw new Error("Choose init or agents");
const db = createClient(rawUrl);

async function main() {
  if (stage === "init") {
    if (await db.user.count() || await db.organisation.count()) throw new Error("Expected an empty migrated database");
    await db.organisation.create({ data: { name: "Synthetic load test", policy: { create: { weekendDays: [] } } } });
    await db.user.create({ data: { name: "Load admin", email: "admin@example.invalid", role: "SUPER_ADMIN" } });
    console.log("Created synthetic organisation and admin");
    return;
  }

  const admin = await db.user.findFirstOrThrow({ where: { email: "admin@example.invalid", role: "SUPER_ADMIN" } });
  const employees = await db.employee.findMany({ orderBy: { id: "asc" } });
  if (employees.length !== 300 || await db.agentDefinition.count() || await db.leaveRequest.count() || await db.leaveType.count()) {
    throw new Error("Expected exactly 300 employees and no agents or leave data");
  }
  await db.employee.updateMany({ where: { id: { not: employees[0].id } }, data: { managerId: employees[0].id } });
  const type = await db.leaveType.create({ data: { name: "Synthetic leave", annualDays: 20 } });
  const futureDate = new Date(Date.now() + 30 * 86400000);
  await db.leaveRequest.createMany({ data: employees.map((employee) => ({
    employeeId: employee.id, typeId: type.id, startDate: futureDate, endDate: futureDate,
    days: 1, createdAt: new Date(Date.now() - 7 * 86400000),
  })) });
  for (let i = 0; i < 20; i++) {
    await db.agentDefinition.create({ data: {
      name: `Synthetic agent ${i}`, authorId: admin.id, status: "PUBLISHED",
      versions: { create: {
        number: 1, request: "Synthetic load test", assumptions: [], publishedAt: new Date(),
        spec: { ...LEAVE_CHASER_SPEC, trigger: { kind: "schedule", frequency: "daily", at: "00:00" } },
      } },
    } });
  }
  console.log("Created 300 pending leave requests and 20 due agents");
}

main().finally(() => db.$disconnect()).catch((error: unknown) => { console.error(error); process.exitCode = 1; });
