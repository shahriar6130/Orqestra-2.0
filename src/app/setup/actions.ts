"use server";
// Server action behind the /setup form. Owner: Person A.
import { modelBase } from "@/lib/model-discovery";
import { databaseUrl, saveOfficeDatabase } from "@/server/database-config";
import { createClient } from "@/server/db";
import { isLocalSetup, migrateOfficeDatabase, OfficeDatabaseError, parseDatabaseUrl } from "@/server/office-bootstrap";
import { SetupConnectionsSchema } from "@/lib/setup-connections";
import { saveAiSettings, type AiSettings } from "@/server/ai-settings";
import { setupAiSettings } from "./model-actions";
import { redirect } from "next/navigation";
import { SetupSchema } from "@/lib/setup-schema";
import { completeSetup, isSetupComplete, SetupError } from "@/server/org/setup";
import { startSession } from "@/server/session";
import { setupGate } from "@/server/setup-gate";
import { setWorkspace } from "@/server/workspace";

type SetupState = { error?: string; fieldErrors?: Record<string, string> };
const ALREADY_SET_UP = "/super-admin?setup=complete";
const CREATED_SIGN_IN = "/super-admin?setup=done";
const boot = globalThis as typeof globalThis & { orqSetupRunning?: boolean };

export async function submitSetup(previous: SetupState, formData: FormData): Promise<SetupState> {
  if (boot.orqSetupRunning) return { error: "Company setup is already running." };
  boot.orqSetupRunning = true;
  try { return await performSetup(previous, formData); }
  finally { boot.orqSetupRunning = false; }
}

async function performSetup(_prev: SetupState, formData: FormData): Promise<SetupState> {
  // A company already exists (another tab, or an earlier submit that failed after commit): go to sign-in, not an error loop.
  if (await isSetupComplete()) redirect(ALREADY_SET_UP);
  if ((await setupGate()) !== "open") return { error: "Setup is locked. Reload the page and enter the setup key." };

  const raw = Object.fromEntries(
    [...formData.entries()].filter(([k, v]) => k !== "logo" && typeof v === "string"),
  );
  const local = await isLocalSetup();
  const supplied = typeof raw.databaseUrl === "string" ? raw.databaseUrl.trim() : "";
  const target = local ? parseDatabaseUrl(supplied) : databaseUrl();
  if (!target) return { error: "Check the connection settings.", fieldErrors: { databaseUrl: local ? "Paste the PostgreSQL connection URL (local or online). It must end with the database name." : "Configure the PostgreSQL connection on the server." } };
  const base = typeof raw.aiUrl === "string" ? modelBase(raw.aiUrl) : null;
  const connections = SetupConnectionsSchema.safeParse({ aiProvider: raw.aiProvider, aiUrl: base?.href ?? raw.aiUrl ?? "", aiModel: raw.aiModel ?? "" });
  if (!connections.success) return { error: "Check the connection settings.", fieldErrors: Object.fromEntries(connections.error.issues.map((i) => [String(i.path[0]), i.message])) };
  const provider = connections.data.aiProvider;
  // A service the person chose here (local or cloud). Its key is saved with the AI settings, never in the company record.
  let aiSettings: AiSettings | null = null;
  if (provider !== "mock" && provider !== "configured") {
    const ai = await setupAiSettings({ provider, url: connections.data.aiUrl, token: typeof raw.aiToken === "string" ? raw.aiToken : undefined, model: connections.data.aiModel });
    if ("error" in ai) return { error: "Check the connection settings.", fieldErrors: { aiUrl: ai.error } };
    aiSettings = ai.settings;
  }
  const parsed = SetupSchema.safeParse(raw);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0]);
      fieldErrors[key] ??= issue.message;
    }
    return { error: "Check the highlighted fields.", fieldErrors };
  }

  let logo: { bytes: Uint8Array } | null = null;
  const file = formData.get("logo");
  if (file instanceof File && file.size > 0) {
    logo = { bytes: new Uint8Array(await file.arrayBuffer()) };
  }

  let ownerId!: string;
  let adminEmployeeId: string | null = null;
  let alreadySetUp = false;
  setWorkspace("real");
  let client: ReturnType<typeof createClient> | undefined;
  try {
    if (local) {
      await migrateOfficeDatabase(target);
      client = createClient(target);
      ({ ownerId, adminEmployeeId } = await completeSetup(parsed.data, logo, connections.data, client));
      saveOfficeDatabase(target);
    } else {
      ({ ownerId, adminEmployeeId } = await completeSetup(parsed.data, logo, connections.data));
    }
  } catch (e) {
    if (e instanceof OfficeDatabaseError) return { error: "Check the connection settings.", fieldErrors: { databaseUrl: e.message } };
    if (e instanceof SetupError && e.alreadyComplete) alreadySetUp = true;
    else if (e instanceof SetupError) return { error: e.message };
    else return { error: "Company setup could not finish. Check the database and server configuration." };
  } finally {
    await client?.$disconnect().catch(() => {});
  }
  if (alreadySetUp) redirect(ALREADY_SET_UP);
  if (aiSettings) await saveAiSettings(aiSettings).catch((error) => console.error("setup: company created but the AI settings could not be saved", error instanceof Error ? error.name : "unknown")); // can be set again in Settings → AI
  // The company is committed from here on. If signing in fails, never report "could not save":
  // send the founder to sign in with the password they just chose.
  try {
    await startSession({ id: ownerId, role: "SUPER_ADMIN", locale: "en", authVersion: 0 });
  } catch (error) {
    console.error("setup: company created but the first session could not start", error instanceof Error ? error.name : "unknown");
    redirect(CREATED_SIGN_IN);
  }
  // With a second admin, land on their page: that is where the Owner gets their invite link.
  redirect(adminEmployeeId ? `/employees/${adminEmployeeId}?invite=1` : "/dashboard");
}
