"use server";
// Recovery for a local installation whose saved database cannot be reached (issue #13).
// Only the local setup operator (development, loopback, ORQESTRA_LOCAL_SETUP=1) may use it.
import { redirect } from "next/navigation";
import { forgetOfficeDatabase, saveOfficeDatabase } from "@/server/database-config";
import { isLocalSetup, OfficeDatabaseError, parseLocalDatabase, verifyExistingOfficeDatabase } from "@/server/office-bootstrap";
import { staffEntry } from "@/lib/site-hosts";

export type ReconnectState = { error?: string };

export async function reconnectOfficeDatabase(_prev: ReconnectState, formData: FormData): Promise<ReconnectState> {
  if (!(await isLocalSetup())) return { error: "Only the local setup can change the database." };
  const raw = formData.get("databaseUrl");
  const url = parseLocalDatabase(typeof raw === "string" ? raw.trim() : "");
  if (!url) return { error: "Enter a URL for a local PostgreSQL database, for example postgresql://user:password@localhost:5432/orqestra." };
  try { await verifyExistingOfficeDatabase(url); }
  catch (error) {
    if (error instanceof OfficeDatabaseError) return { error: error.message };
    throw error;
  }
  forgetOfficeDatabase();
  saveOfficeDatabase(url);
  redirect(staffEntry());
}

export async function forgetSavedDatabase(): Promise<void> {
  if (!(await isLocalSetup())) redirect("/database-unavailable");
  forgetOfficeDatabase();
  redirect("/setup");
}
