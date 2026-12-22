import { z } from "zod";
import { modelBase } from "./model-discovery";
import { modelServiceToken } from "./trusted-model-service";

const serviceUrl = z.string().trim().max(512).refine((value) => {
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) && !url.username && !url.password && !url.search && !url.hash;
  } catch { return false; }
}, "Enter an HTTP(S) endpoint without credentials, query parameters or a fragment.");

export const SetupConnectionsSchema = z.object({
  aiProvider: z.enum(["configured", "mock", "http", "ollama", "anthropic"]),
  aiUrl: z.string().trim().max(512),
  aiModel: z.string().trim().max(150),
}).superRefine((input, ctx) => {
  if (input.aiProvider === "configured" || input.aiProvider === "mock") return;
  // Ollama and Anthropic have well-known addresses, so only an OpenAI-compatible service must be given one.
  if ((input.aiProvider === "http" || input.aiUrl) && !serviceUrl.safeParse(input.aiUrl).success) ctx.addIssue({ code: "custom", path: ["aiUrl"], message: "Enter the service address, such as https://api.openai.com/v1 or http://localhost:11434. No key, query or fragment in it." });
  if (!input.aiModel) ctx.addIssue({ code: "custom", path: ["aiModel"], message: "Enter the model name." });
});

export type SetupConnections = z.infer<typeof SetupConnectionsSchema>;
export function aiEnvironment(config: SetupConnections, env: Record<string, string | undefined>): Record<string, string | undefined> {
  if (config.aiProvider === "configured") return env;
  if (config.aiProvider === "mock") return { ...env, AI_PROVIDER: "mock" };
  const base = modelBase(config.aiUrl);
  return { ...env, AI_PROVIDER: config.aiProvider, AI_SERVICE_URL: config.aiUrl, AI_SERVICE_TOKEN: base ? modelServiceToken(base, config.aiProvider, env) : undefined,
    AI_MODEL_COMPILE: config.aiModel, AI_MODEL_EVALUATE: config.aiModel, AI_MODEL_CRITERIA: config.aiModel };
}
