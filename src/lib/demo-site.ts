// A public product demo (DEMO_SITE=1): the whole deployment is the sample company "Brightwave Studio".
// Visitors sign in with one click as any role, can change sample data freely (it resets every day), but cannot
// point the app at other servers or databases, which would turn a public demo into an open relay.
export const demoSite = (env: Record<string, string | undefined> = process.env): boolean => env.DEMO_SITE === "1";

export const DEMO_LOCKED = "This is switched off in the demo.";

/** A message to show instead of doing the work, or null when the action is allowed. */
export const demoLock = (env: Record<string, string | undefined> = process.env): string | null => (demoSite(env) ? DEMO_LOCKED : null);

export const DEMO_CANDIDATE_EMAIL = "demo.candidate@orqestra.example";

/** A same-site path that starts with one of the allowed prefixes; null for anything else (so no open redirects). */
export function safeLocalPath(to: string | null, prefixes: string[]): string | null {
  if (!to || to.startsWith("//") || to.includes("\\") || /[\r\n]/.test(to)) return null;
  return prefixes.some((p) => to === p || to.startsWith(`${p}/`) || to.startsWith(`${p}?`)) ? to : null;
}
