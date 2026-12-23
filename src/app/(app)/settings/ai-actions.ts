"use server";
import { demoLock } from "@/lib/demo-site";
// Super Admin: edit, test and reset the AI connection. Saving needs the person's password.
import { revalidatePath } from "next/cache";
import { rolesFor } from "@/lib/roles";
import { confirmPassword } from "@/server/confirm-password";
import { emit } from "@/server/events";
import { Forbidden, requireRole } from "@/server/guard";
import { AiSettingsSchema, clearAiSettings, readAiSettings, saveAiSettings, type AiSettings } from "@/server/ai-settings";
import { listModels, testChat, testEmbedding } from "@/server/ai-tools";
import { inferProvider } from "@/lib/model-discovery";
import { heavyActionThrottle } from "@/server/throttle";

export type AiFormState = { error?: string; ok?: string; models?: string[]; fieldErrors?: Record<string, string> };

/** What the form currently shows, merged with saved keys the browser never sees. */
function fromForm(form: FormData): { ok: true; value: AiSettings } | { ok: false; error: AiFormState } {
  const old = readAiSettings();
  const text = (k: string) => String(form.get(k) ?? "").trim();
  const typed = String(form.get("token") ?? "");
  const typedEmbed = String(form.get("embeddingToken") ?? "");
  // The kind of service is worked out from the address; the sample AI is a tick box. There is no drop-down to get wrong.
  const provider = form.get("sample") === "on" ? "mock" : inferProvider(text("url"));
  const parsed = AiSettingsSchema.safeParse({
    provider, url: text("url"), model: text("model"), embeddingUrl: text("embeddingUrl"), embeddingModel: text("embeddingModel"),
    token: typed || (old && old.provider === provider && old.url === text("url") ? old.token : undefined),
    embeddingToken: typedEmbed || (old && old.embeddingUrl === text("embeddingUrl") ? old.embeddingToken : undefined),
    timeoutMs: Number(form.get("timeoutMs") || 20000), maxTokens: Number(form.get("maxTokens") || 4096),
  });
  if (parsed.success) return { ok: true, value: parsed.data };
  const fieldErrors: Record<string, string> = {};
  for (const i of parsed.error.issues) fieldErrors[String(i.path[0])] ??= i.message;
  return { ok: false, error: { error: "Check the highlighted fields.", fieldErrors } };
}

async function admin(): Promise<boolean> {
  try { await requireRole(...rolesFor("data.manage")); return true; } catch (e) { if (e instanceof Forbidden) return false; throw e; }
}

export async function saveAiAction(_prev: AiFormState, form: FormData): Promise<AiFormState> {
  { const locked = demoLock(); if (locked) return { error: locked } as never; }
  if (!(await admin())) return { error: "Only a Super Admin can change the AI connection." };
  const check = await confirmPassword(form.get("password"));
  if (!check.ok) return { error: check.error };
  const v = fromForm(form);
  if (!v.ok) return v.error;
  await saveAiSettings(v.value);
  const actor = await requireRole(...rolesFor("data.manage"));
  await emit(actor.id, "settings.updated", "Settings", "ai", { ai: true, provider: v.value.provider });
  revalidatePath("/settings");
  return { ok: "AI connection saved. New requests use it straight away." };
}

export async function resetAiAction(_prev: AiFormState, form: FormData): Promise<AiFormState> {
  { const locked = demoLock(); if (locked) return { error: locked } as never; }
  if (!(await admin())) return { error: "Only a Super Admin can change the AI connection." };
  const check = await confirmPassword(form.get("password"));
  if (!check.ok) return { error: check.error };
  await clearAiSettings();
  const actor = await requireRole(...rolesFor("data.manage"));
  await emit(actor.id, "settings.updated", "Settings", "ai", { ai: "reset" });
  revalidatePath("/settings");
  return { ok: "Back to the server's default AI connection." };
}

/** Tests the values in the form, saved or not, so a Super Admin can check before saving. */
export async function testAiAction(kind: "models" | "chat" | "embedding", form: FormData): Promise<AiFormState> {
  { const locked = demoLock(); if (locked) return { error: locked } as never; }
  if (!(await admin())) return { error: "Only a Super Admin can test the AI connection." };
  const actor = await requireRole(...rolesFor("data.manage"));
  if (!heavyActionThrottle.hit(`ai-test:${actor.id}`).allowed) return { error: "Too many tests. Wait a moment and try again." };
  if (kind !== "chat" && !String(form.get("model") ?? "").trim()) form.set("model", "-"); // listing models or testing embeddings does not need a chat model yet
  const v = fromForm(form);
  if (!v.ok) return { error: Object.values(v.error.fieldErrors ?? {})[0] ?? "Check the fields above." }; // say what is wrong, not just that something is
  const r = kind === "models" ? await listModels(v.value) : kind === "chat" ? await testChat(v.value) : await testEmbedding(v.value);
  return r.ok ? { ok: r.detail, models: r.models } : { error: r.detail };
}
