// The public demo signs visitors in without a password. Server only; callers must have checked demoSite().
import { safeLocalPath } from "@/lib/demo-site";
import { homeForRole, type RoleName } from "@/lib/roles";
import { staffEntry } from "@/lib/site-hosts";
import { dbForWorkspace } from "@/server/db";
import { signInDemoCandidate } from "@/server/hiring/candidate-auth";
import { DEMO_OWNER_EMAIL } from "@/server/demo/seed";
import { startSession } from "@/server/session";

export const DEMO_STAFF: Record<"SUPER_ADMIN" | "ADMIN" | "EMPLOYEE", string> = {
  SUPER_ADMIN: DEMO_OWNER_EMAIL,
  ADMIN: "rukhsana.parvin@brightwave.example",
  // The seeded handover agent sends its proposal to Tanvir, the Engineering manager.
  // Use that account for the one-click employee demo so the Studio journey reaches Inbox.
  EMPLOYEE: "tanvir.ahmed@brightwave.example",
};

/** Signs in as the wanted sample person and returns the path to send them to. */
export async function demoEnter(as: string | null, to: string | null = null): Promise<string> {
  try {
    if (as === "CANDIDATE") return (await signInDemoCandidate()) ? (safeLocalPath(to, ["/jobs", "/interview"]) ?? "/jobs/me") : "/jobs";
    const role = (as && Object.hasOwn(DEMO_STAFF, as) ? as : "SUPER_ADMIN") as keyof typeof DEMO_STAFF;
    // Visitors can edit sample data, so put the accounts back as they should be on every entry.
    const person = await dbForWorkspace("real").user.update({
      where: { email: DEMO_STAFF[role] }, data: { active: true, onboardingPending: false, role },
      select: { id: true, role: true, locale: true, authVersion: true },
    });
    await startSession({ id: person.id, role: person.role as RoleName, locale: person.locale, authVersion: person.authVersion });
    return safeLocalPath(to, ["/settings"]) ?? homeForRole(person.role as RoleName);
  } catch {
    return `${staffEntry()}?demo=unavailable`;
  }
}
