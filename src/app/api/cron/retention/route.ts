import { connection } from "next/server";
import { getEnv } from "@/env";
import { cronAuthorized } from "@/server/request-guards";
import { pruneLogbook } from "@/server/platform/logbook";
import { runRetention } from "@/server/rights";

// Daily retention and anonymisation (FR-M17-03, Plan 5.4). Same bearer CRON_SECRET pattern as /api/cron/agents.
// Also accepts the x-cron-secret header with the same secret. Owner: Person A.

async function handle(request: Request) {
  await connection();
  if (!cronAuthorized(request, getEnv().CRON_SECRET)) {
    return Response.json({ error: "unauthorised" }, { status: 401 });
  }
  const result = await runRetention({ system: true });
  const logbookPruned = await pruneLogbook();
  return Response.json({ ...result, logbookPruned });
}

export const GET = handle;
export const POST = handle;
