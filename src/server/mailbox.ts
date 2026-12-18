// Internal company mail: a subject, a body, To and Cc, Inbox / Sent / Archive / Trash, replies kept
// together as a thread. Everyone signed in can write to any active colleague. Unread is per recipient.
import { cleanCompose, PER_MINUTE, preview, type Compose } from "@/lib/mail-format";
import { db } from "@/server/db";
import { requireRole } from "@/server/guard";

export class MailError extends Error {}

export type Folder = "inbox" | "sent" | "archive" | "trash";
export const FOLDERS: Folder[] = ["inbox", "sent", "archive", "trash"];
const DB_FOLDER = { inbox: "INBOX", archive: "ARCHIVE", trash: "TRASH" } as const;

export type MailRow = { id: string; threadId: string; subject: string; snippet: string; at: string; unread: boolean; who: string };
export type MailPerson = { id: string; name: string };
export type MailMessage = { id: string; from: MailPerson; to: MailPerson[]; cc: MailPerson[]; subject: string; body: string; at: string; mine: boolean };
export type MailView = { selected: MailMessage; thread: MailMessage[]; folder: Folder; canReply: boolean };

export async function listPeople(): Promise<{ id: string; name: string; title: string | null }[]> {
  const me = await requireRole();
  const users = await db.user.findMany({ where: { active: true, onboardingPending: false, id: { not: me.id } }, orderBy: { name: "asc" }, take: 500, select: { id: true, name: true, employee: { select: { title: true } } } });
  return users.map((u) => ({ id: u.id, name: u.name, title: u.employee?.title ?? null }));
}

const names = (list: string[]) => (list.length > 2 ? `${list.slice(0, 2).join(", ")} +${list.length - 2}` : list.join(", "));

export async function listMail(folder: Folder, query?: string): Promise<MailRow[]> {
  const me = await requireRole();
  const q = query?.trim().slice(0, 100);
  const match = q ? { OR: [{ subject: { contains: q, mode: "insensitive" as const } }, { body: { contains: q, mode: "insensitive" as const } }] } : {};
  if (folder === "sent") {
    const rows = await db.mail.findMany({
      where: { senderId: me.id, senderTrashedAt: null, ...match }, orderBy: { createdAt: "desc" }, take: 100,
      select: { id: true, threadId: true, subject: true, body: true, createdAt: true, recipients: { select: { user: { select: { name: true } } } } },
    });
    return rows.map((r) => ({ id: r.id, threadId: r.threadId, subject: r.subject, snippet: preview(r.body), at: r.createdAt.toISOString(), unread: false, who: `To: ${names(r.recipients.map((x) => x.user.name))}` }));
  }
  const rows = await db.mailRecipient.findMany({
    where: { userId: me.id, folder: DB_FOLDER[folder], ...(q ? { mail: match } : {}) }, orderBy: { mail: { createdAt: "desc" } }, take: 100,
    select: { readAt: true, mail: { select: { id: true, threadId: true, subject: true, body: true, createdAt: true, sender: { select: { name: true } } } } },
  });
  return rows.map((r) => ({ id: r.mail.id, threadId: r.mail.threadId, subject: r.mail.subject, snippet: preview(r.mail.body), at: r.mail.createdAt.toISOString(), unread: r.readAt === null, who: r.mail.sender.name }));
}

const mailSelect = {
  id: true, threadId: true, subject: true, body: true, createdAt: true, senderId: true, senderTrashedAt: true,
  sender: { select: { id: true, name: true } },
  recipients: { select: { kind: true, userId: true, folder: true, user: { select: { id: true, name: true } } } },
} as const;
type MailRecord = { id: string; subject: string; body: string; createdAt: Date; senderId: string; sender: MailPerson; recipients: { kind: "TO" | "CC"; user: MailPerson }[] };

const shape = (m: MailRecord, me: string): MailMessage => ({
  id: m.id, from: m.sender, subject: m.subject, body: m.body, at: m.createdAt.toISOString(), mine: m.senderId === me,
  to: m.recipients.filter((r) => r.kind === "TO").map((r) => r.user), cc: m.recipients.filter((r) => r.kind === "CC").map((r) => r.user),
});

/** Opens one mail (marks it read for the reader) with the rest of its thread. Null if it is not theirs. */
export async function getMail(id: string): Promise<MailView | null> {
  const me = await requireRole();
  const mail = await db.mail.findUnique({ where: { id }, select: mailSelect });
  if (!mail) return null;
  const mine = mail.recipients.find((r) => r.userId === me.id);
  const isSender = mail.senderId === me.id;
  if (!mine && !isSender) return null;
  if (mine) await db.mailRecipient.updateMany({ where: { mailId: id, userId: me.id, readAt: null }, data: { readAt: new Date() } });
  const siblings = await db.mail.findMany({
    where: { threadId: mail.threadId, OR: [{ senderId: me.id, senderTrashedAt: null }, { recipients: { some: { userId: me.id, folder: { not: "TRASH" } } } }] },
    orderBy: { createdAt: "asc" }, take: 100, select: mailSelect,
  });
  const folder: Folder = mine ? (mine.folder === "ARCHIVE" ? "archive" : mine.folder === "TRASH" ? "trash" : "inbox") : "sent";
  return { selected: shape(mail, me.id), thread: siblings.map((m) => shape(m, me.id)), folder, canReply: true };
}

/** Sends a new mail, or a reply (same thread). Returns the new mail's id. */
export async function composeMail(raw: { to: unknown; cc: unknown; subject: unknown; body: unknown; replyToId?: string | null }): Promise<string> {
  const me = await requireRole();
  const clean = cleanCompose(raw, me.id);
  if (!clean.ok) throw new MailError(clean.error);
  const c: Compose = clean.value;
  const everyone = [...c.to, ...c.cc];
  const found = await db.user.findMany({ where: { id: { in: everyone }, active: true, onboardingPending: false }, select: { id: true } });
  if (found.length !== everyone.length) throw new MailError("One of the people you chose is not available.");
  const recent = await db.mail.count({ where: { senderId: me.id, createdAt: { gte: new Date(Date.now() - 60_000) } } });
  if (recent >= PER_MINUTE) throw new MailError("You are sending mail very fast. Wait a moment.");
  let threadId: string | null = null;
  let replyToId: string | null = null;
  if (raw.replyToId) {
    const parent = await db.mail.findUnique({ where: { id: raw.replyToId }, select: { id: true, threadId: true, senderId: true, recipients: { select: { userId: true } } } });
    if (parent && (parent.senderId === me.id || parent.recipients.some((r) => r.userId === me.id))) { threadId = parent.threadId; replyToId = parent.id; }
  }
  const created = await db.mail.create({
    data: {
      threadId: threadId ?? "pending", senderId: me.id, subject: c.subject, body: c.body, replyToId,
      recipients: { create: [...c.to.map((userId) => ({ userId, kind: "TO" as const })), ...c.cc.map((userId) => ({ userId, kind: "CC" as const }))] },
    },
    select: { id: true },
  });
  if (!threadId) await db.mail.update({ where: { id: created.id }, data: { threadId: created.id } });
  return created.id;
}

/** Moves a mail between the person's own folders. Deleting from Sent hides the sender's copy. */
export async function moveMail(id: string, to: "inbox" | "archive" | "trash"): Promise<void> {
  const me = await requireRole();
  const own = await db.mailRecipient.updateMany({ where: { mailId: id, userId: me.id }, data: { folder: DB_FOLDER[to] } });
  if (own.count === 0 && to === "trash") await db.mail.updateMany({ where: { id, senderId: me.id }, data: { senderTrashedAt: new Date() } });
}

export async function markUnread(id: string): Promise<void> {
  const me = await requireRole();
  await db.mailRecipient.updateMany({ where: { mailId: id, userId: me.id }, data: { readAt: null } });
}

/** What each folder shows next to its name: unread for Inbox, how many for Archive and Trash. */
export async function folderCounts(): Promise<Record<Folder, number>> {
  const me = await requireRole();
  const [unread, archive, trash] = await Promise.all([
    db.mailRecipient.count({ where: { userId: me.id, folder: "INBOX", readAt: null } }),
    db.mailRecipient.count({ where: { userId: me.id, folder: "ARCHIVE" } }),
    db.mailRecipient.count({ where: { userId: me.id, folder: "TRASH" } }),
  ]);
  return { inbox: unread, sent: 0, archive, trash };
}

/** For the sidebar badge. Never throws. */
export async function unreadMailCount(userId: string): Promise<number> {
  try { return await db.mailRecipient.count({ where: { userId, folder: "INBOX", readAt: null } }); } catch { return 0; }
}
