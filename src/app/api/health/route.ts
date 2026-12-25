import { connection } from "next/server";
import { activeAiProvider } from "@/server/ai/client";
import { providerName } from "@/server/ai/providers";
import { db } from "@/server/db";

// Liveness and readiness probe (Plan 10.8, FR-M1-09). Reports the database and the configured
// AI provider. The AI provider is only named, never called, so the probe stays fast and free.
// connection() keeps the response per-request, not cached.
export async function GET() {
  await connection();
  let database: "ok" | "down" = "ok";
  try {
    await db.$queryRaw`select 1`;
  } catch {
    database = "down";
  }
  let ai: string;
  try {
    ai = await activeAiProvider().catch(() => providerName()); // what AI calls really use: the Settings or setup choice, else the server environment
  } catch {
    ai = "not configured";
  }
  return Response.json({ status: database === "ok" ? "ok" : "degraded", database, ai }, { status: database === "ok" ? 200 : 503 });
}
