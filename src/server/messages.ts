// Issue #49: direct messages between people in the company. Everyone signed in can message any
// active colleague. A conversation is unique per pair; unread is counted per person from lastReadAt.
import { cleanMessage, pairKey, PER_MINUTE, preview } from "@/lib/messaging";
import { db } from "@/server/db";
import { requireRole } from "@/server/guard";

export class MessageError extends Error {}

export type ConversationRow = { id: string; otherId: string; name: string; title: string | null; last: string; lastAt: string; lastMine: boolean; unread: number };
export type ThreadMessage = { id: string; mine: boolean; sender: string; body: string; at: string };

const person = { select: { id: true, name: true, employee: { select: { title: true } } } } as const;

export async function listPeople(): Promise<{ id: string; name: string; title: string | null }[]> {
  const me = await requireRole();
  const users = await db.user.findMany({ where: { active: true, onboardingPending: false, id: { not: me.id } }, orderBy: { name: "asc" }, take: 500, select: { id: true, name: true, employee: { select: { title: true } } } });
  return users.map((u) => ({ id: u.id, name: u.name, title: u.employee?.title ?? null }));
}

export async function startConversation(otherUserId: string): Promise<string> {
  const me = await requireRole();
  if (!otherUserId || otherUserId === me.id) throw new MessageError("Choose someone else to message.");
  const other = await db.user.findFirst({ where: { id: otherUserId, active: true, onboardingPending: false }, select: { id: true } });
  if (!other) throw new MessageError("That person is not available.");
  const key = pairKey(me.id, other.id);
  const existing = await db.conversation.findUnique({ where: { pairKey: key }, select: { id: true } });
  if (existing) return existing.id;
  try {
    const c = await db.conversation.create({ data: { pairKey: key, members: { create: [{ userId: me.id }, { userId: other.id }] } }, select: { id: true } });
    return c.id;
  } catch {
    // Both people started it at the same moment: the other request won, use that one.
    const again = await db.conversation.findUnique({ where: { pairKey: key }, select: { id: true } });
    if (again) return again.id;
    throw new MessageError("The conversation could not be started. Try again.");
  }
}

/** Conversations with at least one message; plus `open` (just started, still empty) so the person can write the first one. */
export async function listConversations(open?: string): Promise<ConversationRow[]> {
  const me = await requireRole();
  const mine = await db.conversationMember.findMany({
    where: { userId: me.id }, orderBy: { conversation: { lastMessageAt: "desc" } }, take: 100,
    select: {
      lastReadAt: true,
      conversation: { select: { id: true, members: { where: { userId: { not: me.id } }, select: { user: person } }, messages: { orderBy: { createdAt: "desc" }, take: 1, select: { body: true, senderId: true, createdAt: true } } } },
    },
  });
  const unread = await Promise.all(mine.map((m) => db.message.count({ where: { conversationId: m.conversation.id, senderId: { not: me.id }, createdAt: { gt: m.lastReadAt } } })));
  return mine.flatMap((m, i) => {
    const other = m.conversation.members[0]?.user; const last = m.conversation.messages[0];
    if (!other || (!last && m.conversation.id !== open)) return [];
    if (!last) return [{ id: m.conversation.id, otherId: other.id, name: other.name, title: other.employee?.title ?? null, last: "No messages yet", lastAt: new Date().toISOString(), lastMine: false, unread: 0 }];
    return [{ id: m.conversation.id, otherId: other.id, name: other.name, title: other.employee?.title ?? null, last: preview(last.body), lastAt: last.createdAt.toISOString(), lastMine: last.senderId === me.id, unread: unread[i] }];
  });
}

export async function getThread(conversationId: string, limit = 200): Promise<{ other: { id: string; name: string; title: string | null }; messages: ThreadMessage[] } | null> {
  const me = await requireRole();
  const member = await db.conversationMember.findUnique({ where: { conversationId_userId: { conversationId, userId: me.id } }, select: { conversation: { select: { members: { where: { userId: { not: me.id } }, select: { user: person } } } } } });
  const other = member?.conversation.members[0]?.user;
  if (!member || !other) return null;
  const rows = await db.message.findMany({ where: { conversationId }, orderBy: { createdAt: "desc" }, take: limit, select: { id: true, senderId: true, body: true, createdAt: true, sender: { select: { name: true } } } });
  await db.conversationMember.update({ where: { conversationId_userId: { conversationId, userId: me.id } }, data: { lastReadAt: new Date() } });
  return {
    other: { id: other.id, name: other.name, title: other.employee?.title ?? null },
    messages: rows.reverse().map((r) => ({ id: r.id, mine: r.senderId === me.id, sender: r.sender.name, body: r.body, at: r.createdAt.toISOString() })),
  };
}

export async function sendMessage(conversationId: string, raw: unknown): Promise<void> {
  const me = await requireRole();
  const clean = cleanMessage(raw);
  if (!clean.ok) throw new MessageError(clean.error);
  const member = await db.conversationMember.findUnique({ where: { conversationId_userId: { conversationId, userId: me.id } }, select: { userId: true } });
  if (!member) throw new MessageError("That conversation is not available.");
  const recent = await db.message.count({ where: { senderId: me.id, createdAt: { gte: new Date(Date.now() - 60_000) } } });
  if (recent >= PER_MINUTE) throw new MessageError("You are sending messages very fast. Wait a moment.");
  const now = new Date();
  await db.$transaction([
    db.message.create({ data: { conversationId, senderId: me.id, body: clean.body, createdAt: now } }),
    db.conversation.update({ where: { id: conversationId }, data: { lastMessageAt: now } }),
    db.conversationMember.update({ where: { conversationId_userId: { conversationId, userId: me.id } }, data: { lastReadAt: now } }),
  ]);
}

/** For the sidebar badge. Never throws. */
export async function unreadMessageCount(userId: string): Promise<number> {
  try {
    const mine = await db.conversationMember.findMany({ where: { userId }, select: { conversationId: true, lastReadAt: true } });
    const counts = await Promise.all(mine.map((m) => db.message.count({ where: { conversationId: m.conversationId, senderId: { not: userId }, createdAt: { gt: m.lastReadAt } } })));
    return counts.reduce((a, b) => a + b, 0);
  } catch { return 0; }
}
