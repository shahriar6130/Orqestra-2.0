"use server";
// Sign-in, demo entry and sign-out. Owner: Person A (Plan 5.1).
import { compare, hash } from "bcryptjs";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { matchesEntry, ROLE_ENTRY } from "@/lib/role-entry";
import { homeForRole, type RoleName } from "@/lib/roles";
import { createClient, dbForWorkspace } from "@/server/db";
import { databaseUrl, forgetOfficeDatabase } from "@/server/database-config";
import { isLocalSetup } from "@/server/office-bootstrap";
import { verifyDemoDatabases } from "@/server/demo/database-safety";
import { ensureDemoData } from "@/server/demo/ensure";
import { DEMO_OWNER_EMAIL } from "@/server/demo/seed";
import { emit } from "@/server/events";
import { recordLogbookEvent } from "@/server/platform/logbook";
import { isSetupComplete } from "@/server/org/setup";
import { endSession, startSession } from "@/server/session";
import { emailKey, ipKey, requestIp, signInThrottle } from "@/server/throttle";
import { demoSite } from "@/lib/demo-site";
import { demoDatabaseUrl, demoEnabled, setWorkspace } from "@/server/workspace";
import { setupPath, staffEntry } from "@/lib/site-hosts";

export type SignInState = { error?: string; email?: string };

// A real hash, computed once, compared when the email is unknown so that both
// outcomes take about the same time.
let dummyHash: string | undefined;

export async function signIn(expectedRole: RoleName | null, _prev: SignInState, formData: FormData): Promise<SignInState> {
  if (!(await isSetupComplete())) redirect("/setup");
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) return { error: "Enter your email and password.", email };
  const h = await headers();
  // Without a forwarded address (desktop, local dev) there is no real IP, and a shared "unknown" key would lock everyone out.
  const ip = requestIp(h);
  if (signInThrottle.blocked(emailKey(email)) || (ip && signInThrottle.blocked(ipKey(ip)))) {
    return { error: "Too many attempts. Wait a few minutes and try again.", email };
  }

  const user = await dbForWorkspace("real").user.findUnique({ where: { email } });
  dummyHash ??= await hash("orqestra-timing-pad", 12);
  const ok = await compare(password, user?.passwordHash ?? dummyHash);
  if (!user || !user.active || user.onboardingPending || !user.passwordHash || !ok) {
    signInThrottle.fail(emailKey(email));
    if (ip) signInThrottle.fail(ipKey(ip));
    await recordLogbookEvent("auth.sign_in_denied");
    return { error: "That email and password do not match.", email };
  }
  signInThrottle.clear(emailKey(email));
  if (!matchesEntry(user.role, expectedRole)) {
    return { error: `This account uses the ${ROLE_ENTRY[user.role].label} entrance. Choose that entrance and sign in again.`, email };
  }

  setWorkspace("real");
  await startSession({ id: user.id, role: user.role as RoleName, locale: user.locale, authVersion: user.authVersion });
  await emit(user.id, "user.signed_in", "User", user.id);
  await recordLogbookEvent("auth.sign_in_succeeded");
  redirect(homeForRole(user.role));
}

/** One seeded demo person per role entrance (issue #5). */
const DEMO_ACCOUNTS: Record<RoleName, string> = {
  SUPER_ADMIN: DEMO_OWNER_EMAIL,
  ADMIN: "rukhsana.parvin@brightwave.example",
  EMPLOYEE: "rafiq.hasan@brightwave.example",
};

/** Opens the demo company as the chosen role (the owner by default). The demo has its own database and its own data. */
export async function enterDemo(role: unknown = "SUPER_ADMIN"): Promise<void> {
  if (demoSite()) return enterDemoSite(role);
  if (!demoEnabled()) redirect(staffEntry());
  const email = typeof role === "string" && Object.hasOwn(DEMO_ACCOUNTS, role) ? DEMO_ACCOUNTS[role as RoleName] : DEMO_OWNER_EMAIL;
  let home = "/dashboard";
  let ok = false;
  try {
    const real = databaseUrl();
    if (!real) throw new Error("No office database configured");
    const demo = demoDatabaseUrl(real);
    await verifyDemoDatabases(real, demo);
    const client = createClient(demo);
    try {
      await ensureDemoData(client);
      const person = await client.user.findUnique({ where: { email } });
      if (person?.active) {
        setWorkspace("demo");
        await startSession({ id: person.id, role: person.role as RoleName, locale: person.locale, authVersion: person.authVersion });
        home = homeForRole(person.role as RoleName);
        ok = true;
      }
    } finally {
      await client.$disconnect();
    }
  } catch {
    ok = false;
  }
  if (!ok) {
    setWorkspace("real");
    redirect(`${staffEntry()}?demo=unavailable`);
  }
  redirect(home);
}

/** The public demo site: the whole deployment is the sample company, so this is a plain sign-in as a seeded person. */
async function enterDemoSite(role: unknown): Promise<void> {
  const wanted: RoleName = typeof role === "string" && Object.hasOwn(DEMO_ACCOUNTS, role) ? (role as RoleName) : "SUPER_ADMIN";
  let home: string | null = null;
  try {
    // Visitors can edit sample data, so put the three demo accounts back as they should be on every entry.
    const person = await dbForWorkspace("real").user.update({
      where: { email: DEMO_ACCOUNTS[wanted] }, data: { active: true, onboardingPending: false, role: wanted },
      select: { id: true, role: true, locale: true, authVersion: true },
    });
    await startSession({ id: person.id, role: person.role as RoleName, locale: person.locale, authVersion: person.authVersion });
    home = homeForRole(person.role as RoleName);
  } catch { /* the demo data is not there yet */ }
  redirect(home ?? `${staffEntry()}?demo=unavailable`);
}

/** Signs out. Leaving the demo also returns the app to the real company. */
export async function signOut(): Promise<void> {
  await endSession();
  setWorkspace("real");
  redirect((await isSetupComplete()) ? staffEntry() : setupPath());
}

/** "Not your company?" Signs out and returns to setup. Only on a local installation. */
export async function leaveCompany(): Promise<void> {
  if (!(await isLocalSetup())) redirect(staffEntry());
  await endSession().catch(() => {});
  setWorkspace("real");
  forgetOfficeDatabase();
  redirect("/setup");
}
