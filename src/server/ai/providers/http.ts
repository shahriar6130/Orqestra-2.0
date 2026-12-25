// OpenAI-compatible chat provider (Plan 8.3, AI-03/04). Ollama uses it with a local base URL.
import type { Provider } from "./types";
import { readCapped } from "./read-capped";

export type HttpConfig = { baseUrl: string; token?: string; ollama?: boolean };

export function createHttpProvider(cfg: HttpConfig, fetchImpl: typeof fetch = fetch): Provider {
  const url = `${cfg.baseUrl.replace(/\/+$/, "")}/chat/completions`;
  return async ({ system, user, model, timeoutMs, temperature, task }) => {
    const headers: Record<string, string> = { "content-type": "application/json" };
    if (cfg.token) headers.authorization = `Bearer ${cfg.token}`;
    const res = await fetchImpl(url, {
      method: "POST",
      headers,
      body: JSON.stringify({
        model,
        temperature,
        ...(cfg.ollama && (task === "compile-agent" || task === "evaluate" || task === "assistant") ? { reasoning_effort: "none" } : {}),
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      }),
      signal: AbortSignal.timeout(timeoutMs),
      redirect: "error", // an AI service that redirects is not followed: it could point at an internal address
    });
    // Status only: a response body could echo the prompt, and errors are logged.
    if (!res.ok) throw new Error(`provider status ${res.status}`);
    const j = JSON.parse(await readCapped(res)) as {
      choices?: { message?: { content?: unknown } }[];
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    };
    const text = j.choices?.[0]?.message?.content;
    if (typeof text !== "string") throw new Error("provider reply has no text");
    return { text, tokensIn: j.usage?.prompt_tokens ?? 0, tokensOut: j.usage?.completion_tokens ?? 0 };
  };
}
