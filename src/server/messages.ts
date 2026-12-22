// Internal messaging between colleagues: conversations (one person, or a group such as a whole department) made of
// short messages, newest at the bottom. It is stored in the Mail / MailRecipient tables (a conversation is a "thread"),
// so no email server is involved and nothing leaves the app. Everyone signed in can message any active colleague.
import { BODY_MAX, PER_MINUTE, preview, RECIPIENTS_MAX } from "@/lib/mail-format";
import { db } from "@/server/db";
import { requireRole } from "@/server/guard";

export class MessageError extends Error {}

export type Person = { id: string; name: string; title: string | null; department: string | null };
export type Conversation = { threadId: string; others: Person[]; snippet: string; at: string; unread: number; lastFromMe: boolean };
export type ChatMessage = { id: string; from: Person; body: string; at: string; mine: boolean };
export type ConversationView = { threadId: string; others: Person[]; messages: ChatMessage[] };

const personSelect = { id: true, name: true, employee: { select: { title: true, department: { select: { name: true } } } } } as const;
type PersonRow = { id: string; name: string; employee: { title: string | null; department: { name: string } | null } | null };
const toPerson = (u: PersonRow): Person => ({ id: u.id, name: u.name, title: u.employee?.title ?? null, department: u.employee?.department?.name ?? null });

/** Everyone you can write to, with their department, so the sender can see exactly who they are choosing. */
export async function listPeople(): Promise<Person[]> {
  const me = await requireRole();
  const users = await db.user.findMany({ where: { active: true, onboardingPending: false, id: { not: me.id } }, orderBy: { name: "asc" }, take: 1000, select: personSelect });
  return users.map(toPerson);
}

const visibleToMe = (meId: string) => ({ OR: [{ senderId: meId, senderTrashedAt: null }, { recipients: { some: { userId: meId, folder: { not: "TRASH" as const } } } }] });
const mailSelect = {
  id: true, threadId: true, body: true, createdAt: true, senderId: true,
  sender: { select: personSelect },
  recipients: { select: { userId: true, readAt: true, user: { select: personSelect } } },
} as const;
type MailRow = { id: string; threadId: string; body: string; createdAt: Date; senderId: string; sender: PersonRow; recipients: { userId: string; readAt: Date | null; user: PersonRow }[] };

/** Everyone in the conversation except the reader. */
function othersOf(rows: MailRow[], meId: string): Person[] {
  const seen = new Map<string, Person>();
  for (const m of rows) {
    for (const u of [m.sender, ...m.recipients.map((r) => r.user)]) if (u.id !== meId && !seen.has(u.id)) seen.set(u.id, toPerson(u));
  }
  return [...seen.values()].sort((a, b) => a.name.localeCompare(b.name));
}
const participantKey = (rows: MailRow[]) => [...new Set(rows.flatMap((m) => [m.senderId, ...m.recipients.map((r) => r.userId)]))].sort().join("|");

/** Your conversations, most recent first. */
export async function listConversations(query?: string): Promise<Conversation[]> {
  const me = await requireRole();
  const rows = (await db.mail.findMany({ where: visibleToMe(me.id), orderBy: { createdAt: "desc" }, take: 500, select: mailSelect })) as MailRow[];
  const byThread = new Map<string, MailRow[]>();
  for (const m of rows) byThread.set(m.threadId, [...(byThread.get(m.threadId) ?? []), m]);
  const q = query?.trim().toLowerCase();
  const out: Conversation[] = [];
  for (const [threadId, mails] of byThread) {
    const others = othersOf(mails, me.id);
    if (q && !`${others.map((p) => `${p.name} ${p.department ?? ""}`).join(" ")} ${mails.map((m) => m.body).join(" ")}`.toLowerCase().includes(q)) continue;
    const last = mails[0];
    out.push({
      threadId, others, snippet: preview(last.body), at: last.createdAt.toISOString(), lastFromMe: last.senderId === me.id,
      unread: mails.filter((m) => m.recipients.some((r) => r.userId === me.id && r.readAt === null)).length,
    });
  }
  return out.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 100);
}

/** Opens a conversation and marks it read. Null when you are not part of it. */
export async function getConversation(threadId: string): Promise<ConversationView | null> {
  const me = await requireRole();
  const mails = (await db.mail.findMany({ where: { threadId, ...visibleToMe(me.id) }, orderBy: { createdAt: "asc" }, take: 300, select: mailSelect })) as MailRow[];
  if (mails.length === 0) return null;
  await db.mailRecipient.updateMany({ where: { userId: me.id, readAt: null, mail: { threadId } }, data: { readAt: new Date() } });
  return {
    threadId, others: othersOf(mails, me.id),
    messages: mails.map((m) => ({ id: m.id, from: toPerson(m.sender), body: m.body, at: m.createdAt.toISOString(), mine: m.senderId === me.id })),
  };
}

function cleanBody(raw: unknown): string {
  const body = typeof raw === "string" ? raw.replace(/\r\n/g, "\n").trim() : "";
  if (!body) throw new MessageError("Write the message first.");
  if (body.length > BODY_MAX) throw new MessageError(`Keep the message under ${BODY_MAX.toLocaleString("en-US")} characters.`);
  return body;
}

/**
 * Sends a message. With a conversation id it goes to everyone already in it. Otherwise it goes to the chosen people,
 * and continues the earlier conversation with exactly those people if there is one.
 * Returns the conversation id.
 */
export async function sendMessage(input: { to?: unknown; body: unknown; threadId?: string | null }): Promise<string> {
  const me = await requireRole();
  const body = cleanBody(input.body);
  const recent = await db.mail.count({ where: { senderId: me.id, createdAt: { gte: new Date(Date.now() - 60_000) } } });
  if (recent >= PER_MINUTE) throw new MessageError("You are sending messages very fast. Wait a moment.");

  let threadId: string | null = null;
  let recipients: string[];
  if (input.threadId) {
    const mails = (await db.mail.findMany({ where: { threadId: input.threadId, ...visibleToMe(me.id) }, take: 300, select: mailSelect })) as MailRow[];
    if (mails.length === 0) throw new MessageError("That conversation is not available.");
    threadId = input.threadId;
    recipients = othersOf(mails, me.id).map((p) => p.id);
  } else {
    recipients = [...new Set((Array.isArray(input.to) ? input.to : []).filter((x): x is string => typeof x === "string" && x.trim() !== "").map((x) => x.trim()))].filter((id) => id !== me.id);
    if (recipients.length === 0) throw new MessageError("Choose who to send this to.");
    if (recipients.length > RECIPIENTS_MAX) throw new MessageError(`Send to at most ${RECIPIENTS_MAX} people at once.`);
  }
  const found = await db.user.findMany({ where: { id: { in: recipients }, active: true, onboardingPending: false }, select: { id: true } });
  if (found.length !== recipients.length) throw new MessageError("One of the people you chose is not available.");

  if (!threadId) {
    const want = [...recipients, me.id].sort().join("|");
    const mine = (await db.mail.findMany({ where: visibleToMe(me.id), orderBy: { createdAt: "desc" }, take: 500, select: mailSelect })) as MailRow[];
    const groups = new Map<string, MailRow[]>();
    for (const m of mine) groups.set(m.threadId, [...(groups.get(m.threadId) ?? []), m]);
    for (const [id, list] of groups) if (participantKey(list) === want) { threadId = id; break; }
  }

  const created = await db.mail.create({
    data: { threadId: threadId ?? "pending", senderId: me.id, subject: "Message", body, recipients: { create: recipients.map((userId) => ({ userId, kind: "TO" as const })) } },
    select: { id: true },
  });
  if (!threadId) { threadId = created.id; await db.mail.update({ where: { id: created.id }, data: { threadId } }); }
  return threadId;
}

/** Removes the conversation from your own list. Other people keep theirs, and it returns if someone writes again. */
export async function deleteConversation(threadId: string): Promise<void> {
  const me = await requireRole();
  await db.mailRecipient.updateMany({ where: { userId: me.id, mail: { threadId } }, data: { folder: "TRASH" } });
  await db.mail.updateMany({ where: { threadId, senderId: me.id }, data: { senderTrashedAt: new Date() } });
}

/** For the sidebar badge: unread messages. Never throws. */
export async function unreadMessageCount(userId: string): Promise<number> {
  try { return await db.mailRecipient.count({ where: { userId, folder: "INBOX", readAt: null } }); } catch { return 0; }
}
