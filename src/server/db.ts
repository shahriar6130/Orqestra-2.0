// Prisma client (Plan 3.3 server/db.ts). Owner: Person A. Frozen interface: `db`.
// Uses the pg driver adapter required by Prisma 7. Clients are created lazily, one per
// workspace (real or demo), so importing this module opens no connection.
import { databaseUrl } from "./database-config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import { demoDatabaseUrl, getWorkspace, type Workspace } from "@/server/workspace";

const globalForDb = globalThis as unknown as { __orqDbs?: Partial<Record<Workspace, { url: string; client: PrismaClient }>> };

export function createClient(url: string): PrismaClient {
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: url, ...(process.env.VERCEL ? { max: 3 } : {}) }) /* serverless: many small instances share the database */ });
}

export function dbForWorkspace(ws: Workspace): PrismaClient {
  const clients = (globalForDb.__orqDbs ??= {});
  const real = databaseUrl();
  const url = ws === "demo" && real ? demoDatabaseUrl(real) : real;
  if (!url) throw new Error("No office database configured");
  const cached = clients[ws];
  if (cached?.url === url) return cached.client;
  const client = createClient(url);
  clients[ws] = { url, client };
  void cached?.client?.$disconnect().catch(() => {});
  return client;
}

export const db: PrismaClient = new Proxy({} as PrismaClient, {
  get(_target, prop) {
    return Reflect.get(dbForWorkspace(getWorkspace()), prop);
  },
});
