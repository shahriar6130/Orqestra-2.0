import { isLocalSetup } from "@/server/office-bootstrap";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { isSetupComplete } from "@/server/org/setup";
import { demoEnabled } from "@/server/workspace";
import { SetupFlow } from "./SetupFlow";
import { SetupUnlock } from "./unlock";
import { setupGate } from "@/server/setup-gate";
import { staffEntry } from "@/lib/site-hosts";

// /setup (Plan 5.1): the first thing a new installation shows. Once the
// Organisation exists, this route goes to the role chooser.
// Gated on the database (first-run check), so the route is rendered per request.
export const instant = false;

export default async function SetupPage({ searchParams }: { searchParams: Promise<{ demo?: string }> }) {
  await connection();
  if (await isSetupComplete()) redirect(staffEntry());
  const gate = await setupGate();
  if (gate === "no-key-configured") return <main className="grid min-h-dvh place-items-center bg-bg px-6"><div role="status" className="max-w-md text-center"><h1 className="font-display text-[28px] text-ink">Setup is locked</h1><p className="mt-3 text-[15px] leading-7 text-muted">This server is public, so setup needs a key. Whoever runs the server must set the SETUP_KEY setting, then reload this page.</p></div></main>;
  if (gate === "needs-key") return <SetupUnlock />;
  const { demo } = await searchParams;
  return <SetupFlow localDatabase={await isLocalSetup()} demo={demoEnabled()} demoUnavailable={demo === "unavailable"} serverAi={Boolean(process.env.AI_SERVICE_URL || (process.env.AI_PROVIDER && process.env.AI_PROVIDER !== "mock"))} />;
}
