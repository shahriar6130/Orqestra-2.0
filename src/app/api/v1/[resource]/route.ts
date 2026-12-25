import { connection } from "next/server";
import { feedThrottle, ipKey, requestIp, tooManyResponse } from "@/server/throttle";
import { authorizeApiKey } from "@/server/agents/api-keys";
import { RESOURCES, readResource, type Resource } from "@/server/agents/read-api";

const headers = { "Cache-Control": "no-store" };

export async function GET(request: Request, { params }: { params: Promise<{ resource: string }> }) {
  await connection();
  const { resource: name } = await params;
  if (!Object.hasOwn(RESOURCES, name)) return Response.json({ error: "Resource not found" }, { status: 404, headers });
  const resource = name as Resource;
  const hit = feedThrottle.hit(`v1:${ipKey(requestIp(request.headers) ?? "local")}`);
  if (!hit.allowed) return tooManyResponse(hit.retryAfterMs ?? 60_000);
  try {
    const status = await authorizeApiKey(request.headers.get("authorization"), RESOURCES[resource].scope);
    if (status === 401) return Response.json({ error: "A valid API key is required" }, { status, headers: { ...headers, "WWW-Authenticate": "Bearer" } });
    if (status === 403) return Response.json({ error: "The API key does not have the required scope" }, { status, headers });
    const query = new URL(request.url).searchParams;
    const limit = query.get("limit") ?? "50";
    const cursor = query.get("cursor") ?? undefined;
    if (!/^[1-9]\d{0,2}$/.test(limit) || Number(limit) > 100 || (cursor !== undefined && !/^[a-zA-Z0-9_-]{1,128}$/.test(cursor))) {
      return Response.json({ error: "Use a limit from 1 to 100 and a cursor from a previous response" }, { status: 400, headers });
    }
    return Response.json(await readResource(resource, Number(limit), cursor), { headers });
  } catch {
    return Response.json({ error: "The resource is temporarily unavailable" }, { status: 503, headers });
  }
}
