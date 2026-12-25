import { cookies } from "next/headers";
import { connection, NextResponse } from "next/server";
import { isRole } from "@/lib/roles";
import { ROLE_ENTRY } from "@/lib/role-entry";
import { staffEntry } from "@/lib/site-hosts";
import { getEnv } from "@/env";
import { buildAuthRequest, discover, FLOW_COOKIE, FLOW_MINUTES, oidcConfig, signFlow } from "@/server/oidc";
import { ipKey, oidcThrottle, requestIp } from "@/server/throttle";

export async function GET(request: Request) {
  await connection();
  const role = new URL(request.url).searchParams.get("role");
  const entryRole = isRole(role) ? role : undefined;
  const fail = () => NextResponse.redirect(new URL(`${entryRole ? ROLE_ENTRY[entryRole].href : staffEntry()}?error=sso`, getEnv().APP_URL));
  if (!oidcThrottle.hit(ipKey(requestIp(request.headers) ?? "local")).allowed) return fail();
  const cfg = oidcConfig();
  if (!cfg) return fail();
  try {
    const d = await discover(cfg.issuer);
    const req = buildAuthRequest(cfg, d);
    (await cookies()).set(FLOW_COOKIE, signFlow({ ...req, entryRole }, getEnv().AUTH_SECRET), {
      httpOnly: true,
      sameSite: "lax", // the provider redirects back with a top-level GET
      secure: process.env.NODE_ENV === "production",
      path: "/api/auth/oidc",
      maxAge: FLOW_MINUTES * 60,
    });
    return NextResponse.redirect(req.url);
  } catch {
    return fail();
  }
}
