import { cookies } from "next/headers";
import { connection, NextResponse, type NextRequest } from "next/server";
import { getEnv } from "@/env";
import { matchesEntry, ROLE_ENTRY } from "@/lib/role-entry";
import { staffEntry } from "@/lib/site-hosts";
import { homeForRole, type RoleName } from "@/lib/roles";
import { db } from "@/server/db";
import { emit } from "@/server/events";
import { completeCallback, FLOW_COOKIE, oidcConfig, verifyFlow } from "@/server/oidc";
import { bindOidcIdentity } from "@/server/oidc-identity";
import { recordLogbookEvent } from "@/server/platform/logbook";
import { endSession, startSession } from "@/server/session";
import { ipKey, oidcThrottle, requestIp } from "@/server/throttle";
import { setWorkspace } from "@/server/workspace";

export async function GET(request: NextRequest) {
  await connection();
  const base = getEnv().APP_URL;
  const jar = await cookies();
  const flow = verifyFlow(jar.get(FLOW_COOKIE)?.value, getEnv().AUTH_SECRET);
  jar.delete({ name: FLOW_COOKIE, path: "/api/auth/oidc" }); // one use only
  let issued = false;
  try {
    if (!oidcThrottle.hit(ipKey(requestIp(request.headers) ?? "local")).allowed) throw new Error("throttled");
    const cfg = oidcConfig();
    if (!cfg) throw new Error("disabled");
    setWorkspace("real");
    const q = request.nextUrl.searchParams;
    const r = await completeCallback({
      cfg,
      flow,
      query: { code: q.get("code"), state: q.get("state"), error: q.get("error") },
      findUserByEmail: (email) => db.user.findUnique({ where: { email, onboardingPending: false }, select: { id: true, role: true, locale: true, active: true, authVersion: true } }),
    });
    if (!matchesEntry(r.user.role, flow?.entryRole)) throw new Error("entry mismatch");
    await bindOidcIdentity({ userId: r.user.id, authVersion: r.user.authVersion, email: r.email, issuer: cfg.issuer, subject: r.sub });
    await startSession({ id: r.user.id, role: r.user.role as RoleName, locale: r.user.locale, authVersion: r.user.authVersion });
    issued = true;
    await emit(r.user.id, "user.signed_in", "User", r.user.id, { method: "oidc" });
    await recordLogbookEvent("auth.sign_in_succeeded");
    return NextResponse.redirect(new URL(homeForRole(r.user.role as RoleName), base));
  } catch {
    if (issued) await endSession().catch(() => {});
    const reference = await recordLogbookEvent("auth.sign_in_failed");
    const target = new URL(`${flow?.entryRole ? ROLE_ENTRY[flow.entryRole].href : staffEntry()}?error=sso`, base);
    if (reference) target.searchParams.set("reference", reference);
    return NextResponse.redirect(target);
  }
}
