import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { rolesFor } from "@/lib/roles";
import { db } from "@/server/db";
import { requireRole } from "@/server/guard";

export const API_SCOPES = ["employees:read", "leave:read", "hiring:read", "agents:read", "exit:read", "events:read"] as const;
export type ApiScope = typeof API_SCOPES[number];
const PREFIX = "orq_live_";
const KEY = /^Bearer (orq_live_[A-Za-z0-9_-]{32})$/i;
const KeyInput = z.object({
  name: z.string().trim().min(1).max(100),
  scopes: z.array(z.enum(API_SCOPES)).min(1).max(API_SCOPES.length),
});

export class ApiKeyError extends Error {}
const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

export async function createApiKey(input: unknown) {
  const actor = await requireRole(...rolesFor("agents.integrations"));
  const parsed = KeyInput.safeParse(input);
  if (!parsed.success) throw new ApiKeyError("Give the key a name and choose at least one scope.");
  const random = randomBytes(24).toString("base64url");
  const value = PREFIX + random;
  await db.apiKey.create({ data: {
    name: parsed.data.name,
    keyHash: sha256(value), prefix: random.slice(0, 8),
    scopes: [...new Set(parsed.data.scopes)], createdById: actor.id,
  } });
  return value;
}

export async function revokeApiKey(id: string) {
  await requireRole(...rolesFor("agents.integrations"));
  await db.apiKey.updateMany({ where: { id, revokedAt: null }, data: { revokedAt: new Date() } });
}

export async function authorizeApiKey(header: string | null, scope: ApiScope): Promise<200 | 401 | 403> {
  const token = header?.match(KEY)?.[1];
  if (!token) return 401;
  const key = await db.apiKey.findUnique({
    where: { keyHash: sha256(token) },
    select: { id: true, scopes: true, revokedAt: true, lastUsedAt: true },
  });
  if (!key || key.revokedAt) return 401;
  if (!key.scopes.includes(scope)) return 403;
  // "Last used" only moves once a minute, so a busy or hostile caller cannot turn every request into a database write.
  if (key.lastUsedAt && Date.now() - key.lastUsedAt.getTime() < 60_000) return 200;
  const used = await db.apiKey.updateMany({ where: { id: key.id, revokedAt: null }, data: { lastUsedAt: new Date() } });
  return used.count ? 200 : 401;
}
