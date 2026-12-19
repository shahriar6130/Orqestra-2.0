import { timingSafeEqual } from "node:crypto";
import { connection } from "next/server";
import { getEnv } from "@/env";
import { demoSite } from "@/lib/demo-site";
import { db } from "@/server/db";
import { resetDemoSite } from "@/server/demo/site";

// Daily reset of the public demo (DEMO_SITE=1 only). Same CRON_SECRET bearer pattern as the other cron routes.
function secretMatches(request: Request, secret: string): boolean {
  const supplied = request.headers.get("authorization") ?? `Bearer ${request.headers.get("x-cron-secret") ?? ""}`;
  const a = Buffer.from(supplied); const b = Buffer.from(`Bearer ${secret}`);
  return a.length === b.length && timingSafeEqual(a, b);
}

async function handle(request: Request) {
  await connection();
  if (!demoSite()) return Response.json({ error: "not a demo site" }, { status: 404 });
  if (!secretMatches(request, getEnv().CRON_SECRET)) return Response.json({ error: "unauthorised" }, { status: 401 });
  await resetDemoSite(db);
  return Response.json({ reset: true });
}

export const GET = handle;
export const POST = handle;
