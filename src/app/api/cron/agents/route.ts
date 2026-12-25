import { connection } from "next/server";
import { getEnv } from "@/env";
import { cronAuthorized } from "@/server/request-guards";
import { runDueAgents, sendWeeklyBriefing } from "@/server/agents";
import { runReminders } from "@/server/reminders";
import { runRetention } from "@/server/rights";

// Scheduled work (Plan 5.4). Call every 5 minutes. Accepts only the bearer
// CRON_SECRET. Owner: Person A (route); B owns the two agent functions.

export async function GET(request: Request) {
  await connection();
  if (!cronAuthorized(request, getEnv().CRON_SECRET)) {
    return Response.json({ error: "unauthorised" }, { status: 401 });
  }
  const agents = await runDueAgents();
  const briefing = await sendWeeklyBriefing();
  const retention = await runRetention();
  const reminders = await runReminders();
  return Response.json({ agents, briefing, retention, reminders });
}
