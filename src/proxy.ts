import { NextResponse, type NextRequest } from "next/server";
import { hostConfig, pathMode, routeByHost, routeByPath } from "@/lib/site-hosts";

// Sends staff pages to the work host and visitor pages to the public host (see src/lib/site-hosts.ts).
export function proxy(request: NextRequest) {
  const cfg = hostConfig();
  if (!cfg) {
    if (!pathMode()) return NextResponse.next();
    if (request.headers.has("x-orq-rewritten")) return NextResponse.next(); // a rewritten request is never rewritten again
    const r = routeByPath(request.nextUrl.pathname);
    if (r.action === "next") return NextResponse.next();
    const url = request.nextUrl.clone();
    url.pathname = r.to;
    const headers = new Headers(request.headers);
    headers.set("x-orq-rewritten", "1");
    return NextResponse.rewrite(url, { request: { headers } });
  }
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  const { pathname, search } = request.nextUrl;
  const d = routeByHost(host?.split(",")[0].trim() ?? null, pathname, search, cfg);
  if (d.action === "notfound") return new NextResponse("Not found", { status: 404 });
  if (d.action === "redirect") {
    const proto = request.headers.get("x-forwarded-proto")?.split(",")[0].trim() ?? request.nextUrl.protocol.replace(":", "");
    return NextResponse.redirect(`${proto}://${d.host}${d.path}`, 307);
  }
  return NextResponse.next();
}

export const config = { matcher: ["/((?!_next/|favicon.ico|icon.png|brand-mark.png|fonts/|team/|demo-avatars/).*)"] };
