// Checks a Super Admin can run against the AI connection: list models, a chat round trip, an embedding.
// Each returns a short human message; none of them logs or returns a key or a model's full reply.
import { modelBase, modelIds } from "@/lib/model-discovery";
import { providerFor } from "@/server/ai/providers";
import { serviceUrl, type AiSettings } from "@/server/ai-settings";

export type ToolResult = { ok: boolean; detail: string; models?: string[] };

const OLLAMA_DEFAULT = "http://localhost:11434/v1";
const ANTHROPIC_DEFAULT = "https://api.anthropic.com/v1";

const baseFor = (s: AiSettings) => modelBase(s.url || (s.provider === "anthropic" ? ANTHROPIC_DEFAULT : s.provider === "ollama" ? OLLAMA_DEFAULT : ""));

function headersFor(provider: AiSettings["provider"], token?: string): Headers {
  const h = new Headers({ accept: "application/json" });
  if (provider === "anthropic") { h.set("anthropic-version", "2023-06-01"); if (token) h.set("x-api-key", token); }
  else if (token) h.set("authorization", `Bearer ${token}`);
  return h;
}

/** A hosted server (Vercel) has no "localhost" that is the user's computer. Say so instead of a vague network error. */
const hostedLocal = (base: URL | null): string | null =>
  base && process.env.VERCEL && ["localhost", "127.0.0.1", "[::1]"].includes(base.hostname) ? "This server is online, so it cannot reach an AI running on your own computer (localhost). Use a cloud service address, or run Orqestra on the same computer as the AI." : null;

const why = (error: unknown) => error instanceof DOMException && error.name === "TimeoutError" ? "The service did not answer within a minute. A local model may still be loading; try again." : "Could not reach the service. Check the address.";

export async function listModels(s: AiSettings, f: typeof fetch = fetch): Promise<ToolResult> {
  const base = baseFor(s);
  if (s.provider === "mock" || !base) return { ok: false, detail: "Choose a service and enter its address first." };
  const local = hostedLocal(base); if (local) return { ok: false, detail: local };
  try {
    const res = await f(new URL(`${base.href}/models`), { headers: headersFor(s.provider, s.token), signal: AbortSignal.timeout(10000), redirect: "error", cache: "no-store" });
    if (res.status === 401 || res.status === 403) return { ok: false, detail: "The service rejected the key (HTTP " + res.status + ")." };
    if (!res.ok) return { ok: false, detail: `The service answered HTTP ${res.status} when listing models.` };
    const models = modelIds(await res.json());
    return { ok: true, detail: `${models.length} model${models.length === 1 ? "" : "s"} available.`, models };
  } catch (error) { return { ok: false, detail: why(error) }; }
}

/** One tiny request through the same provider code the app uses, so a pass means the real thing works. */
export async function testChat(s: AiSettings, f: typeof fetch = fetch): Promise<ToolResult> {
  if (s.provider === "mock") return { ok: true, detail: "Mock AI needs no connection. It answers with built-in sample results." };
  const local = hostedLocal(baseFor(s)); if (local) return { ok: false, detail: local };
  const started = Date.now();
  try {
    const env = { AI_PROVIDER: s.provider, AI_SERVICE_URL: serviceUrl(s.url), AI_SERVICE_TOKEN: s.token || undefined, AI_MAX_TOKENS: "64" };
    const provider = providerFor(env, f);
    const r = await provider({ task: "draft-criteria", system: 'Reply with the JSON object {"ok":true} and nothing else.', user: "ping", model: s.model, timeoutMs: 60000, temperature: 0 });
    return { ok: true, detail: `${s.model} answered in ${((Date.now() - started) / 1000).toFixed(1)} s (${r.tokensIn + r.tokensOut} tokens).` };
  } catch (error) {
    const m = error instanceof Error ? error.message : "";
    const status = /status (\d+)/.exec(m)?.[1];
    if (status === "401" || status === "403") return { ok: false, detail: "The service rejected the key." };
    if (status === "404") return { ok: false, detail: "The service does not know that model or address (HTTP 404)." };
    if (status) return { ok: false, detail: `The service answered HTTP ${status}.` };
    if (/no text/.test(m)) return { ok: false, detail: "The service answered, but with no text. Check the model name." };
    return { ok: false, detail: why(error) };
  }
}

export async function testEmbedding(s: AiSettings, f: typeof fetch = fetch): Promise<ToolResult> {
  if (!s.embeddingModel) return { ok: false, detail: "Enter an embedding model first." };
  const own = s.embeddingUrl;
  const base = modelBase(own || (s.provider === "anthropic" || s.provider === "mock" ? "" : s.url || (s.provider === "ollama" ? OLLAMA_DEFAULT : "")));
  if (!base) return { ok: false, detail: "Enter an embedding service address. Anthropic has no embeddings, so use another OpenAI-compatible service." };
  // Never send the chat key to a different address than the one it was saved for.
  const sameService = !own || own === s.url;
  const token = own ? (s.embeddingToken || (sameService ? s.token : undefined)) : s.token;
  try {
    const headers = headersFor("http", token); headers.set("content-type", "application/json");
    const res = await f(new URL(`${base.href}/embeddings`), { method: "POST", headers, body: JSON.stringify({ model: s.embeddingModel, input: "Orqestra embedding test" }), signal: AbortSignal.timeout(60000), redirect: "error", cache: "no-store" });
    if (res.status === 401 || res.status === 403) return { ok: false, detail: "The service rejected the key." };
    if (!res.ok) return { ok: false, detail: `The service answered HTTP ${res.status}. Check the embedding model name.` };
    const j = (await res.json()) as { data?: { embedding?: unknown }[] };
    const vec = j.data?.[0]?.embedding;
    if (!Array.isArray(vec) || vec.length === 0) return { ok: false, detail: "The service answered, but returned no embedding." };
    return { ok: true, detail: `${s.embeddingModel} works: ${vec.length}-dimension vectors.` };
  } catch (error) { return { ok: false, detail: why(error) }; }
}
