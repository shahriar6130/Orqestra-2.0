// Run from the repo root: npx tsx scripts/dev-login.ts
import { randomBytes } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import pg from "pg";
import { databaseUrl } from "../src/server/database-config";
import { createClient } from "../src/server/db";
import { seedDemo } from "../src/server/demo/seed";

const name = "orqestra_dev_login";
const origin = "http://127.0.0.1:3301";

async function main() {
  const source = databaseUrl();
  if (!source) throw new Error("Configure a local PostgreSQL connection first.");
  const url = new URL(source);
  if (!["postgresql:", "postgres:"].includes(url.protocol) || !["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) || url.pathname === `/${name}`) {
    throw new Error("Use a local connection to a different database as the starting configuration.");
  }
  const admin = new URL(url);
  admin.pathname = "/postgres";
  const pgClient = new pg.Client({ connectionString: admin.toString() });
  let created = false;
  await pgClient.connect();
  try {
    const { rowCount } = await pgClient.query("SELECT 1 FROM pg_database WHERE datname = $1", [name]);
    if (!rowCount) {
      await pgClient.query('CREATE DATABASE "orqestra_dev_login"');
      created = true;
    }
  } finally { await pgClient.end(); }
  url.pathname = `/${name}`;
  const storage = join(homedir(), ".orqestra-dev-login");
  mkdirSync(storage, { mode: 0o700, recursive: true });
  const env = { ...process.env, DATABASE_URL: url.toString(), STORAGE_DIR: storage, NEXT_DIST_DIR: ".next/dev-login", ORQESTRA_DEV_LOGIN: "1", ORQESTRA_LOCAL_SETUP: "0", DEMO_ENABLED: "0", AUTH_SECRET: randomBytes(32).toString("hex"), CRON_SECRET: randomBytes(32).toString("hex"), APP_URL: origin, AI_PROVIDER: "mock", AI_SERVICE_URL: "", AI_SERVICE_TOKEN: "", OIDC_ISSUER: "", BREVO_API_KEY: "", STORAGE_DRIVER: "local" };
  const migrate = spawnSync(process.execPath, [resolve("node_modules/prisma/build/index.js"), "migrate", "deploy"], { env, stdio: "inherit" });
  if (migrate.status !== 0) throw new Error("Could not migrate the developer database.");
  const db = createClient(url.toString());
  try {
    if (created) await seedDemo(db);
    const users = await db.user.findMany({ where: { active: true, onboardingPending: false, email: { in: ["amina.rahman@brightwave.example", "rukhsana.parvin@brightwave.example", "rafiq.hasan@brightwave.example"] } }, select: { email: true, role: true } });
    if (users.length !== 3 || new Set(users.map((user) => user.role)).size !== 3) throw new Error("Expected three developer fixture accounts. No existing database was reseeded.");
    console.log(`Verified fixtures: ${users.map((user) => user.role).sort().join(", ")}`);
  } finally { await db.$disconnect(); }
  console.log(`Developer sign-in: ${origin}/dev-login`);
  const server = spawn(process.execPath, [resolve("node_modules/next/dist/bin/next"), "dev", "--hostname", "127.0.0.1", "--port", "3301"], { env, stdio: "inherit" });
  for (const sig of ["SIGINT", "SIGTERM"] as const) process.once(sig, () => { server.kill(sig); });
  server.on("exit", (code) => { process.exitCode = code ?? 0; });
}

main().catch((error) => { console.error(error.message); process.exitCode = 1; });
