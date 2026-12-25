"use server";
// The AI step of first-run setup: list models and test the connection, for a service on this computer or in the cloud.
// The key a person types here goes only to the address next to it, and is saved (server side) when setup finishes.
import { modelBase } from "@/lib/model-discovery";
import { trustedModelService } from "@/lib/trusted-model-service";
import { AiSettingsSchema, type AiSettings } from "@/server/ai-settings";
import { listModels, testChat, type ToolResult } from "@/server/ai-tools";
import { setupGate } from "@/server/setup-gate";
import { isLocalSetup, isLoopback } from "@/server/office-bootstrap";
import { isSetupComplete } from "@/server/org/setup";
import { actionIp, heavyActionThrottle, ipKey } from "@/server/throttle";

const PROVIDERS = ["http", "ollama", "anthropic"] as const;
type Provider = (typeof PROVIDERS)[number];
export type SetupAiInput = { provider: string; url: string; token?: string; model?: string };
export type SetupAiResult = { ok?: string; error?: string; models?: string[] };

/**
 * Any address is fine when setup runs on this computer, or on a server whose setup is locked behind SETUP_KEY (the person
 * typing is the operator). A server open to anyone may only use the AI service it was configured with.
 */
export async function mayUseAnyAiAddress(): Promise<boolean> {
  return (await isLocalSetup()) || (Boolean(process.env.SETUP_KEY || process.env.VERCEL) && (await setupGate()) === "open");
}

/** The settings these inputs describe, or the reason they cannot be used. Shared with the final setup step. */
export async function setupAiSettings(input: SetupAiInput): Promise<{ settings: AiSettings } | { error: string }> {
  const provider = PROVIDERS.find((p) => p === input.provider) as Provider | undefined;
  if (!provider) return { error: "Choose an AI service." };
  const rawUrl = (input.url ?? "").trim();
  const base = rawUrl ? modelBase(rawUrl) : null;
  if (rawUrl && !base) return { error: "Enter the service address, such as https://api.openai.com/v1 or http://localhost:11434. No key, query or fragment in it." };
  if (!rawUrl && provider === "http") return { error: "Enter the service address, such as https://api.openai.com/v1." };
  if (base && !(await mayUseAnyAiAddress()) && !trustedModelService(base, provider)) return { error: "This server can only use the AI service it was set up with. Choose \"Use server configuration\"." };
  if (base && isLoopback(base.hostname) && !(await isLocalSetup())) return { error: "This server cannot reach an AI service running on your computer (localhost). Use a cloud service, or run Orqestra on the same computer as the AI." };
  const parsed = AiSettingsSchema.safeParse({ provider, url: base?.href.replace(/\/+$/, "") ?? "", token: input.token?.trim() || undefined, model: (input.model ?? "").trim() || "-" });
  return parsed.success ? { settings: parsed.data } : { error: parsed.error.issues[0]?.message ?? "Check the AI settings." };
}

async function guarded(input: SetupAiInput, run: (s: AiSettings) => Promise<ToolResult>): Promise<SetupAiResult> {
  if (await isSetupComplete()) return { error: "Setup is already complete. Change the AI connection in Settings → AI." };
  if ((await setupGate()) !== "open") return { error: "Setup is locked. Enter the setup key first." }; // no outbound request for someone who has not unlocked setup
  if (!heavyActionThrottle.hit(`models:${ipKey(await actionIp())}`).allowed) return { error: "Too many checks. Wait a moment and try again." };
  const s = await setupAiSettings(input);
  if ("error" in s) return { error: s.error };
  const r = await run(s.settings);
  return r.ok ? { ok: r.detail, models: r.models } : { error: r.detail };
}

export async function discoverSetupModels(input: SetupAiInput): Promise<SetupAiResult> {
  return guarded(input, listModels);
}

export async function testSetupAi(input: SetupAiInput): Promise<SetupAiResult> {
  if (!(input.model ?? "").trim()) return { error: "Choose or type a model first." };
  return guarded(input, testChat);
}
