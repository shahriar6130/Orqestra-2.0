import { exportByToken } from "@/server/hiring/portal";

// "Request a copy of my data" (FR-M16-03): a JSON download for the application this link belongs to.
export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  try {
    const r = await exportByToken(token);
    if (!r.ok) return new Response(r.error, { status: 404, headers: { "content-type": "text/plain; charset=utf-8", "referrer-policy": "no-referrer" } });
    return new Response(JSON.stringify(r.data, null, 2), {
      headers: {
        "content-type": "application/json; charset=utf-8",
        "content-disposition": 'attachment; filename="my-application-data.json"',
        "cache-control": "private, no-store",
        "referrer-policy": "no-referrer",
      },
    });
  } catch (e) {
    console.error("portal export failed", e instanceof Error ? e.name : "unknown");
    return new Response("Something went wrong. Please try again.", { status: 500 });
  }
}
