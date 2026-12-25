// Anthropic messages adapter, no SDK (Plan 8.3, AI-05). Model names and the token
// limit come from the environment, never from code.
import type { Provider } from "./types";
import { readCapped } from "./read-capped";

export type AnthropicConfig = {
  apiKey: string;
  /** Base URL including /v1, for example https://api.anthropic.com/v1 */
  baseUrl: string;
  maxTokens: number;
};

export function createAnthropicProvider(cfg: AnthropicConfig, fetchImpl: typeof fetch = fetch): Provider {
  const url = `${cfg.baseUrl.replace(/\/+$/, "")}/messages`;
  return async ({ system, user, model, timeoutMs, temperature }) => {
    const res = await fetchImpl(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": cfg.apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model,
        max_tokens: cfg.maxTokens,
        temperature,
        system,
        messages: [{ role: "user", content: user }],
      }),
      signal: AbortSignal.timeout(timeoutMs),
      redirect: "error", // an AI service that redirects is not followed: it could point at an internal address
    });
    if (!res.ok) throw new Error(`provider status ${res.status}`);
    const j = JSON.parse(await readCapped(res)) as {
      content?: { type?: string; text?: string }[];
      usage?: { input_tokens?: number; output_tokens?: number };
    };
    const text = (j.content ?? [])
      .filter((b) => b.type === undefined || b.type === "text")
      .map((b) => b.text ?? "")
      .join("");
    if (!text) throw new Error("provider reply has no text");
    return { text, tokensIn: j.usage?.input_tokens ?? 0, tokensOut: j.usage?.output_tokens ?? 0 };
  };
}
