// Notifications: short messages to one person about something that needs them. Created by notify-rules.ts from events,
// read from the bell and /notifications. Email goes out too for the important ones when the person allows it.
import { db } from "@/server/db";
import { sendMail } from "@/server/mail";

export type NotifyInput = { kind: string; title: string; body?: string; href: string; dedupe?: string; email?: boolean };
const KEEP_DAYS = 60;

/** Adds the notification for each person (never twice for the same dedupe key). */
export async function notify(userIds: string[], n: NotifyInput): Promise<void> {
  const ids = [...new Set(userIds)];
  if (!ids.length) return;
  await db.notification.createMany({
    data: ids.map((userId) => ({ userId, kind: n.kind, title: n.title.slice(0, 200), body: n.body?.slice(0, 400) ?? null, href: n.href, dedupe: n.dedupe ?? null })),
    skipDuplicates: true,
  });
  if (!n.email) return;
  const people = await db.user.findMany({ where: { id: { in: ids }, active: true, notifyEmail: true }, select: { email: true } });
  const base = process.env.APP_URL?.replace(/\/$/, "") ?? "";
  await Promise.all(people.map((p) => sendMail(p.email, n.title, `${n.title}${n.body ? `\n\n${n.body}` : ""}\n\nOpen it: ${base}${n.href}`).catch(() => null)));
}

export type NotificationRow = { id: string; kind: string; title: string; body: string | null; href: string; read: boolean; at: string };

export async function listNotifications(userId: string, take = 30): Promise<NotificationRow[]> {
  const rows = await db.notification.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take });
  return rows.map((r) => ({ id: r.id, kind: r.kind, title: r.title, body: r.body, href: r.href, read: Boolean(r.readAt), at: r.createdAt.toISOString() }));
}

export const unreadNotificationCount = (userId: string) => db.notification.count({ where: { userId, readAt: null } });

export async function markRead(userId: string, id?: string): Promise<void> {
  await db.notification.updateMany({ where: { userId, readAt: null, ...(id ? { id } : {}) }, data: { readAt: new Date() } });
}

export async function pruneNotifications(): Promise<number> {
  const r = await db.notification.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - KEEP_DAYS * 86_400_000) } } });
  return r.count;
}

export async function setNotifyEmail(userId: string, on: boolean): Promise<void> {
  await db.user.update({ where: { id: userId }, data: { notifyEmail: on } });
}
