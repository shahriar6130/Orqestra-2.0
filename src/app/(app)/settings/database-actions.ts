"use server";
import { demoLock } from "@/lib/demo-site";
// Issues #42 and #41: Super Admin views and changes the database connection from Settings.
// Changing it needs (1) the person's password, (2) a successful connection check, and
// (3) typing the new database's name, because the whole company switches to it.
import { redirect } from "next/navigation";
import { rolesFor } from "@/lib/roles";
import { confirmPassword } from "@/server/confirm-password";
import { forgetOfficeDatabase, saveOfficeDatabase } from "@/server/database-config";
import { emit } from "@/server/events";
import { Forbidden, requireRole } from "@/server/guard";
import { isLocalSetup, OfficeDatabaseError, parseLocalDatabase, probeOfficeDatabase, verifyExistingOfficeDatabase } from "@/server/office-bootstrap";
import { staffEntry } from "@/lib/site-hosts";

export type DatabaseState = { error?: string; ok?: string; database?: string };

const URL_HELP = "Enter a URL for a local PostgreSQL database, for example postgresql://user:password@localhost:5432/orqestra.";

async function guard() {
  const actor = await requireRole(...rolesFor("data.manage"));
  if (!(await isLocalSetup())) throw new OfficeDatabaseError("This server's database is set by its administrator (DATABASE_URL), so it can't be changed here.");
  return actor;
}

export async function testDatabaseAction(_prev: DatabaseState, form: FormData): Promise<DatabaseState> {
  { const locked = demoLock(); if (locked) return { error: locked } as never; }
  try {
    await guard();
    const url = parseLocalDatabase(String(form.get("databaseUrl") ?? "").trim());
    if (!url) return { error: URL_HELP };
    const r = await probeOfficeDatabase(url);
    if (!r.reachable) return { error: "Could not connect. Check that PostgreSQL is running, the database exists and the credentials are right." };
    if (!r.hasCompany) return { error: r.hasTables ? "That database is an Orqestra database without a company. Start company setup to use it." : "That database holds no Orqestra company. To start a new company, set up again instead." };
    return { ok: `Connected. "${r.database}" holds an Orqestra company. Type its name below to switch.`, database: r.database };
  } catch (error) {
    if (error instanceof Forbidden) return { error: "Only a Super Admin can change the database." };
    if (error instanceof OfficeDatabaseError) return { error: error.message };
    throw error;
  }
}

export async function changeDatabaseAction(_prev: DatabaseState, form: FormData): Promise<DatabaseState> {
  { const locked = demoLock(); if (locked) return { error: locked } as never; }
  let actorId: string;
  try {
    actorId = (await guard()).id;
    const url = parseLocalDatabase(String(form.get("databaseUrl") ?? "").trim());
    if (!url) return { error: URL_HELP };
    const target = decodeURIComponent(new URL(url).pathname.slice(1));
    if (String(form.get("confirmName") ?? "").trim() !== target) return { error: `Type the database name "${target}" to confirm the switch.` };
    const check = await confirmPassword(form.get("password"));
    if (!check.ok) return { error: check.error };
    await verifyExistingOfficeDatabase(url);
    await emit(actorId, "settings.updated", "Settings", "database", { database: target });
    forgetOfficeDatabase();
    saveOfficeDatabase(url);
  } catch (error) {
    if (error instanceof Forbidden) return { error: "Only a Super Admin can change the database." };
    if (error instanceof OfficeDatabaseError) return { error: error.message };
    throw error;
  }
  redirect(staffEntry());
}
