"use server";
// "Test connection" on the setup page: read-only. Reports whether the pasted URL reaches a database that can hold a new company.
import { describeTarget } from "@/lib/database-url";
import { isLocalSetup, parseDatabaseUrl, probeOfficeDatabase } from "@/server/office-bootstrap";

export type DatabaseCheck = { ok?: string; error?: string };

export async function checkSetupDatabase(raw: string): Promise<DatabaseCheck> {
  if (!(await isLocalSetup())) return { error: "This server's database is set by its administrator, so there is nothing to test here." };
  const url = parseDatabaseUrl(typeof raw === "string" ? raw : "");
  if (!url) return { error: "That is not a usable PostgreSQL URL. It should look like postgresql://user:password@host/database and end with the database name." };
  const r = await probeOfficeDatabase(url);
  if (!r.reachable) return { error: r.problem ?? "Could not connect. Check the URL." };
  if (r.hasCompany) return { error: `Connected, but "${r.database}" already holds an Orqestra company. Choose an empty database, or sign in to that company instead.` };
  const t = describeTarget(url);
  return { ok: `Connected to "${r.database}" on ${t?.host ?? "the server"}${t?.local ? "" : " (online)"}. ${r.hasTables ? "It has Orqestra tables but no company yet." : "Orqestra will create its tables when you finish setup."}` };
}
