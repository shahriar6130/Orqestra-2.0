import { connection } from "next/server";
import { getSignedInUser } from "@/server/current-user";
import { listNotifications, markRead, unreadNotificationCount } from "@/server/notifications";

// The bell: the signed-in person's latest notifications. Only their own, never anyone else's.
export async function GET() {
  await connection();
  const user = await getSignedInUser();
  if (!user) return Response.json({ error: "unauthorised" }, { status: 401 });
  const [items, unread] = await Promise.all([listNotifications(user.id, 12), unreadNotificationCount(user.id)]);
  return Response.json({ items, unread }, { headers: { "cache-control": "private, no-store" } });
}

export async function POST(request: Request) {
  await connection();
  const user = await getSignedInUser();
  if (!user) return Response.json({ error: "unauthorised" }, { status: 401 });
  if (request.headers.get("sec-fetch-site") === "cross-site") return Response.json({ error: "forbidden" }, { status: 403 });
  const body = (await request.json().catch(() => ({}))) as { id?: unknown };
  await markRead(user.id, typeof body.id === "string" ? body.id : undefined);
  return Response.json({ ok: true });
}
