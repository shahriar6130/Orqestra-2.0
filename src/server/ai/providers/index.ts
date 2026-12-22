// Chooses the provider from AI_PROVIDER (AI-03). Reads process.env lazily so tests can set it;
// src/env.ts validates the same variables at startup for the app.
import { createAnthropicProvider } from "./anthropic";
import { createHttpProvider } from "./http";
import { mockProvider } from "./mock";
import type { Provider } from "./types";

type Env = Record<string, string | undefined>;

const OLLAMA_DEFAULT = "http://localhost:11434/v1";
const ANTHROPIC_DEFAULT = "https://api.anthropic.com/v1";
const DEFAULT_MAX_TOKENS = 4096; // overridable with AI_MAX_TOKENS

export function providerName(env: Env = process.env): string {
  return env.AI_PROVIDER || "mock";
}

export function providerFor(env: Env = process.env, fetchImpl?: typeof fetch): Provider {
  switch (providerName(env)) {
    case "mock":
      return mockProvider;
    case "http": {
      if (!env.AI_SERVICE_URL) throw new Error("AI_SERVICE_URL is not set");
      return createHttpProvider({ baseUrl: env.AI_SERVICE_URL, token: env.AI_SERVICE_TOKEN }, fetchImpl);
    }
    case "ollama":
      return createHttpProvider({ baseUrl: env.AI_SERVICE_URL || OLLAMA_DEFAULT, token: env.AI_SERVICE_TOKEN, ollama: true }, fetchImpl);
    case "anthropic": {
      if (!env.AI_SERVICE_TOKEN) throw new Error("AI_SERVICE_TOKEN (Anthropic API key) is not set");
      const maxTokens = Number(env.AI_MAX_TOKENS);
      return createAnthropicProvider(
        {
          apiKey: env.AI_SERVICE_TOKEN,
          baseUrl: env.AI_SERVICE_URL || ANTHROPIC_DEFAULT,
          maxTokens: Number.isInteger(maxTokens) && maxTokens > 0 ? maxTokens : DEFAULT_MAX_TOKENS,
        },
        fetchImpl,
      );
    }
    default:
      throw new Error(`unknown AI_PROVIDER "${providerName(env)}"`);
  }
}
