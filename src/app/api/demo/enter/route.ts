import { connection, type NextRequest } from "next/server";
import { demoSite } from "@/lib/demo-site";
import { demoEnter } from "@/server/demo/enter";

// Public demo only (DEMO_SITE=1): signs the visitor in as a sample person and sends them to that person's home.
// /api/demo/enter?as=SUPER_ADMIN | ADMIN | EMPLOYEE | CANDIDATE. On any other deployment it does not exist.
export async function GET(request: NextRequest) {
  await connection();
  if (!demoSite()) return new Response("Not found", { status: 404 });
  // Another website must not be able to sign a visitor in (an image or hidden frame pointing here).
  if (request.headers.get("sec-fetch-site") === "cross-site" && request.headers.get("sec-fetch-dest") !== "document") return new Response("Forbidden", { status: 403 });
  const home = await demoEnter(request.nextUrl.searchParams.get("as"), request.nextUrl.searchParams.get("to"));
  return new Response(null, { status: 303, headers: { location: home } }); // relative, so it works behind any host name
}
