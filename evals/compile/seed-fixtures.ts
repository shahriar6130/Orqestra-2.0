import { createClient } from "@/server/db";
import { seedCompileFixtures } from "./fixtures";

async function main() {
  const url = process.env.COMPILE_EVAL_DATABASE_URL;
  if (!url) throw new Error("Set COMPILE_EVAL_DATABASE_URL to a freshly migrated disposable local orqestra_eval database.");
  const target = new URL(url);
  if (!["localhost", "127.0.0.1", "::1", "[::1]"].includes(target.hostname) || !target.pathname.startsWith("/orqestra_eval")) {
    throw new Error("The fixture database must be local and its name must start with orqestra_eval.");
  }
  const now = new Date(process.env.COMPILE_EVAL_AT ?? Date.now());
  if (Number.isNaN(now.getTime())) throw new Error("COMPILE_EVAL_AT must be a valid timestamp.");
  const client = createClient(url);
  try {
    await client.$transaction(async (tx) => {
      const counts = await Promise.all([tx.user.count(), tx.leaveType.count(), tx.job.count(), tx.candidate.count(), tx.organisation.count()]);
      if (counts.some(Boolean)) throw new Error("Refusing to seed a nonempty database. Use a freshly migrated disposable database.");
      await seedCompileFixtures(tx, now);
    }, { timeout: 30_000 });
    console.log(`Synthetic compiler fixtures seeded. Evaluate with --at=${now.toISOString()}`);
  } finally { await client.$disconnect(); }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Fixture setup failed.");
  process.exitCode = 1;
});
