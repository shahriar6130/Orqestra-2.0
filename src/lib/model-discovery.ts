import { z } from "zod";

export const ModelServiceSchema = z.object({ provider: z.enum(["http", "ollama", "anthropic"]), url: z.url().max(512) });
export type ModelService = z.infer<typeof ModelServiceSchema>;

/** Canonical base of an AI adapter. Accept a bare origin or an API base such as /v1. */
export function modelBase(value: string): URL | null {
  try {
    const u = new URL(value);
    if (!["http:", "https:"].includes(u.protocol) || u.username || u.password || u.search || u.hash) return null;
    u.pathname = u.pathname.replace(/\/+$/, "") || "/v1";
    return u;
  } catch { return null; }
}

export function modelIds(payload: unknown): string[] {
  if (!payload || typeof payload !== "object") return [];
  const source = Array.isArray((payload as { data?: unknown }).data) ? (payload as { data: unknown[] }).data : (payload as { models?: unknown[] }).models;
  if (!Array.isArray(source)) return [];
  const ids = source.flatMap((row): string[] => {
    if (!row || typeof row !== "object") return [];
    const item = row as { id?: unknown; model?: unknown; name?: unknown };
    const id = item.id ?? item.model ?? item.name;
    return typeof id === "string" && id.trim() && id.length <= 150 && !/[\u0000-\u001f]/.test(id) ? [id.trim()] : [];
  });
  return [...new Set(ids)].sort();
}

/** Which adapter an address needs. Anthropic has its own; everything else speaks the OpenAI-style API (Ollama included). */
export function inferProvider(url: string): "http" | "ollama" | "anthropic" {
  let host = "", port = "";
  try { const u = new URL(url); host = u.hostname; port = u.port; } catch { return "http"; }
  if (host === "api.anthropic.com") return "anthropic";
  if (port === "11434") return "ollama";
  return "http";
}
