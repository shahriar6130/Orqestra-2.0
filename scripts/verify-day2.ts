// Run database-backed data-rights and CSV checks on freshly migrated disposable databases.
import { spawnSync } from "node:child_process";
import { loadEnvConfig } from "@next/env";
import pg from "pg";

loadEnvConfig(process.cwd());

async function main() {
  const configured = process.env.DATABASE_URL;
  if (!configured) throw new Error("DATABASE_URL is required");
  const adminUrl = new URL(configured);
  adminUrl.pathname = "/postgres";
  const admin = new pg.Client({ connectionString: adminUrl.toString() });
  const suffix = `${Date.now()}_${process.pid}`;
  const names = [`orqestra_aud011_${suffix}`, `orqestra_csv_${suffix}`, `orqestra_aud010_${suffix}`];
  const created: string[] = [];
  await admin.connect();
  try {
    for (const name of names) {
      await admin.query(`CREATE DATABASE "${name}"`);
      created.push(name);
      const url = new URL(configured);
      url.pathname = `/${name}`;
      const result = spawnSync("npx", ["prisma", "migrate", "deploy"], { stdio: "inherit", env: { ...process.env, DATABASE_URL: url.toString() } });
      if (result.status !== 0) throw new Error(`Migration failed for ${name}`);
    }
    const rights = new URL(configured); rights.pathname = `/${names[0]}`;
    const csv = new URL(configured); csv.pathname = `/${names[1]}`;
    const validation = new URL(configured); validation.pathname = `/${names[2]}`;
    const result = spawnSync("npx", ["vitest", "run", "--maxWorkers=1", "src/server/rights-journey.integration.test.ts", "src/server/agents/imports.integration.test.ts", "src/server/agents/imports-validation.integration.test.ts"], {
      stdio: "inherit", env: { ...process.env, AUD011_TEST_DATABASE_URL: rights.toString(), AGENT_TEST_DATABASE_URL: csv.toString(), AUD010_TEST_DATABASE_URL: validation.toString() },
    });
    if (result.status !== 0) throw new Error("Database-backed checks failed");
  } finally {
    for (const name of created) await admin.query(`DROP DATABASE "${name}" WITH (FORCE)`);
    await admin.end();
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
