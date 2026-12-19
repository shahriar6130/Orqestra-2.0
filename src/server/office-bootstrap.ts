import { execFile } from "node:child_process";
import path from "node:path";
import { promisify } from "node:util";
import { headers } from "next/headers";
import pg from "pg";

export function isLoopback(hostname: string): boolean {
  return ["localhost", "127.0.0.1", "[::1]"].includes(hostname.toLowerCase());
}

/** Hosted installations keep the operator-controlled environment connection. */
export async function isLocalSetup(): Promise<boolean> {
  if (process.env.NODE_ENV !== "development" || process.env.ORQESTRA_LOCAL_SETUP !== "1") return false;
  const h = await headers();
  try {
    const host = new URL(`http://${h.get("host") ?? ""}`);
    const origin = h.get("origin");
    return isLoopback(host.hostname) && !h.has("forwarded") && (!origin || new URL(origin).host === host.host);
  } catch { return false; }
}

export function parseLocalDatabase(input: string): string | null {
  if (!input || input.length > 4096) return null;
  try {
    const u = new URL(input);
    if (!["postgresql:", "postgres:"].includes(u.protocol) || !isLoopback(u.hostname) || u.hash || u.search || !u.username) return null;
    const db = decodeURIComponent(u.pathname.slice(1));
    if (!/^[a-zA-Z0-9_-]{1,63}$/.test(db) || ["postgres", "template0", "template1"].includes(db.toLowerCase())) return null;
    return u.toString();
  } catch { return null; }
}

export class OfficeDatabaseError extends Error {}
export async function migrateOfficeDatabase(url: string) {
  const probe = new pg.Client({ connectionString: url, connectionTimeoutMillis: 4000, statement_timeout: 4000 });
  try {
    await probe.connect();
    const { rows } = await probe.query<{ tablename: string }>("SELECT tablename FROM pg_tables WHERE schemaname = 'public'");
    const tables = new Set(rows.map((row) => row.tablename));
    if (tables.size) {
      if (!tables.has("_prisma_migrations") || !tables.has("Organisation") || !tables.has("User")) throw new OfficeDatabaseError("Choose an empty database or an unused Orqestra database.");
      const { rowCount } = await probe.query('SELECT 1 FROM "Organisation" LIMIT 1');
      if (rowCount) throw new OfficeDatabaseError("That database already contains an Orqestra company.");
      const users = await probe.query('SELECT 1 FROM "User" LIMIT 1');
      if (users.rowCount) throw new OfficeDatabaseError("That database still contains existing accounts.");
    }
  } catch (error) {
    if (error instanceof OfficeDatabaseError) throw error;
    throw new OfficeDatabaseError("Could not connect to that PostgreSQL database. Check that it exists and the credentials are correct.");
  } finally { await probe.end().catch(() => {}); }

  await deployMigrations(url);
}

async function deployMigrations(url: string) {
  try {
    const cli = path.join(/* turbopackIgnore: true */ process.cwd(), "node_modules/prisma/build/index.js");
    await promisify(execFile)(process.execPath, [cli, "migrate", "deploy"], { cwd: process.cwd(), env: { ...process.env, DATABASE_URL: url }, timeout: 75_000 });
  } catch { throw new OfficeDatabaseError("Could not initialise the database. Check that your PostgreSQL user can create tables in the public schema."); }
}

/**
 * Reconnects a local installation to an existing Orqestra company database (issue #13):
 * it must be reachable and already hold a company. Pending migrations are applied.
 */
export async function verifyExistingOfficeDatabase(url: string) {
  const probe = new pg.Client({ connectionString: url, connectionTimeoutMillis: 4000, statement_timeout: 4000 });
  try {
    await probe.connect();
    const { rows } = await probe.query<{ tablename: string }>("SELECT tablename FROM pg_tables WHERE schemaname = 'public'");
    const tables = new Set(rows.map((row) => row.tablename));
    if (!tables.has("_prisma_migrations") || !tables.has("Organisation")) throw new OfficeDatabaseError("That database has no Orqestra company. To start a new company, set up again instead.");
    const { rowCount } = await probe.query('SELECT 1 FROM "Organisation" LIMIT 1');
    if (!rowCount) throw new OfficeDatabaseError("That database has no Orqestra company. To start a new company, set up again instead.");
  } catch (error) {
    if (error instanceof OfficeDatabaseError) throw error;
    throw new OfficeDatabaseError("Could not connect to that PostgreSQL database. Check that it exists and the credentials are correct.");
  } finally { await probe.end().catch(() => {}); }
  await deployMigrations(url);
}

export type OfficeProbe = { reachable: boolean; database: string; hasCompany: boolean; hasTables: boolean };

/** Issue #42: checks a database without changing anything (no migrations, no writes). */
export async function probeOfficeDatabase(url: string): Promise<OfficeProbe> {
  const database = decodeURIComponent(new URL(url).pathname.slice(1));
  const probe = new pg.Client({ connectionString: url, connectionTimeoutMillis: 4000, statement_timeout: 4000 });
  try {
    await probe.connect();
    const { rows } = await probe.query<{ tablename: string }>("SELECT tablename FROM pg_tables WHERE schemaname = 'public'");
    const tables = new Set(rows.map((row) => row.tablename));
    const hasTables = tables.has("_prisma_migrations") && tables.has("Organisation");
    const hasCompany = hasTables && Boolean((await probe.query('SELECT 1 FROM "Organisation" LIMIT 1')).rowCount);
    return { reachable: true, database, hasCompany, hasTables };
  } catch {
    return { reachable: false, database, hasCompany: false, hasTables: false };
  } finally { await probe.end().catch(() => {}); }
}
