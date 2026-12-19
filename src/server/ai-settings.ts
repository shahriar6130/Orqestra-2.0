// The AI connection a Super Admin sets in Settings: which service, the model, an optional embedding
// model, and the keys. Stored in the storage folder (mode 0600) because it holds API keys, which are
// never sent back to the browser. When saved, it wins over the setup choice and the server's environment.
import { z } from "zod";
import { modelBase } from "@/lib/model-discovery";
import { readSetting, removeSetting, writeSetting } from "@/server/blobstore";

const NAME = ".ai-settings.json";

const url = z.string().trim().max(512).refine((v) => modelBase(v) !== null, "Enter an HTTP(S) address without credentials, query or fragment.");

export const AiSettingsSchema = z.object({
  provider: z.enum(["mock", "http", "ollama", "anthropic"]),
  url: z.string().trim().max(512).default(""),
  token: z.string().max(500).optional(),
  model: z.string().trim().max(150).default(""),
  embeddingUrl: z.string().trim().max(512).default(""),
  embeddingToken: z.string().max(500).optional(),
  embeddingModel: z.string().trim().max(150).default(""),
  timeoutMs: z.number().int().min(1000).max(120000).default(20000),
  maxTokens: z.number().int().min(256).max(32000).default(4096),
}).superRefine((s, ctx) => {
  if (s.provider !== "mock") {
    const needsUrl = s.provider === "http"; // Ollama and Anthropic have defaults
    if ((needsUrl || s.url) && !url.safeParse(s.url).success) ctx.addIssue({ code: "custom", path: ["url"], message: "Enter the service address, such as https://api.openai.com/v1." });
    if (!s.model) ctx.addIssue({ code: "custom", path: ["model"], message: "Enter the model name." });
  }
  if (s.embeddingUrl && !url.safeParse(s.embeddingUrl).success) ctx.addIssue({ code: "custom", path: ["embeddingUrl"], message: "Enter an HTTP(S) address for embeddings." });
});
export type AiSettings = z.infer<typeof AiSettingsSchema>;

export function readAiSettings(): AiSettings | null {
  try {
    const parsed = AiSettingsSchema.safeParse(JSON.parse(readSetting(NAME) ?? "null"));
    return parsed.success ? parsed.data : null;
  } catch { return null; }
}

export async function saveAiSettings(next: AiSettings): Promise<void> {
  await writeSetting(NAME, JSON.stringify(AiSettingsSchema.parse(next)));
}

export async function clearAiSettings(): Promise<void> { await removeSetting(NAME); }

/** Safe for the browser: keys are replaced by "is one saved". */
export function publicAiSettings(s: AiSettings | null = readAiSettings()) {
  return s ? { provider: s.provider, url: s.url, model: s.model, embeddingUrl: s.embeddingUrl, embeddingModel: s.embeddingModel, timeoutMs: s.timeoutMs, maxTokens: s.maxTokens, hasToken: Boolean(s.token), hasEmbeddingToken: Boolean(s.embeddingToken) } : null;
}

/** "http://localhost:11434/" and ".../v1" both mean the API base: always give the providers the /v1 form. */
export const serviceUrl = (value: string): string | undefined => modelBase(value)?.href.replace(/\/+$/, "") || undefined;

/** The environment AI calls should use when a Super Admin has saved settings; null otherwise. */
export function aiSettingsEnv(env: Record<string, string | undefined>, s: AiSettings | null = readAiSettings()): Record<string, string | undefined> | null {
  if (!s) return null;
  if (s.provider === "mock") return { ...env, AI_PROVIDER: "mock" };
  return {
    ...env, AI_PROVIDER: s.provider, AI_SERVICE_URL: serviceUrl(s.url), AI_SERVICE_TOKEN: s.token || undefined,
    AI_MODEL_COMPILE: s.model, AI_MODEL_EVALUATE: s.model, AI_MODEL_CRITERIA: s.model,
    AI_TIMEOUT_MS: String(s.timeoutMs), AI_MAX_TOKENS: String(s.maxTokens),
  };
}
