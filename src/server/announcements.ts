// Issues #40 and #50: company announcements. Super Admin and HR Admin publish straight away; an
// employee's announcement waits for an admin to approve it. Every signed-in person reads published
// ones and has an unread count. Rows hold text only (no links are generated, nothing is emailed).
import { z } from "zod";
import { BODY_MAX, TITLE_MAX } from "@/lib/announcement-limits";
import { can, rolesFor } from "@/lib/roles";
import { db } from "@/server/db";
import { emit } from "@/server/events";
import { requireRole } from "@/server/guard";

export class AnnouncementError extends Error {}

const Input = z.object({
  title: z.string().trim().min(3, "Give the announcement a title of at least 3 characters.").max(TITLE_MAX, `Keep the title under ${TITLE_MAX} characters.`),
  body: z.string().trim().min(5, "Write the announcement.").max(BODY_MAX, `Keep it under ${BODY_MAX} characters.`),
});

export type AnnouncementView = {
  id: string; title: string; body: string; author: string; state: "PENDING" | "PUBLISHED" | "REJECTED";
  at: string; unread: boolean; decisionNote: string | null; mine: boolean;
};

export async function createAnnouncement(raw: unknown): Promise<{ id: string; state: "PENDING" | "PUBLISHED" }> {
  const actor = await requireRole(...rolesFor("announcements.submit"));
  const parsed = Input.safeParse(raw);
  if (!parsed.success) throw new AnnouncementError(parsed.error.issues[0]?.message ?? "Check the announcement and try again.");
  const direct = can("announcements.publish", actor.role);
  const row = await db.announcement.create({
    data: { ...parsed.data, authorId: actor.id, state: direct ? "PUBLISHED" : "PENDING", publishedAt: direct ? new Date() : null, ...(direct ? { decidedById: actor.id } : {}) },
    select: { id: true },
  });
  await emit(actor.id, direct ? "announcement.published" : "announcement.submitted", "Announcement", row.id);
  return { id: row.id, state: direct ? "PUBLISHED" : "PENDING" };
}

export async function decideAnnouncement(id: string, decision: "PUBLISHED" | "REJECTED", note = ""): Promise<void> {
  const actor = await requireRole(...rolesFor("announcements.publish"));
  const reason = note.trim().slice(0, 300);
  if (decision === "REJECTED" && !reason) throw new AnnouncementError("Say why it was not approved, so the author can fix it.");
  const done = await db.announcement.updateMany({
    where: { id, state: "PENDING" },
    data: { state: decision, decidedById: actor.id, decisionNote: reason || null, publishedAt: decision === "PUBLISHED" ? new Date() : null },
  });
  if (!done.count) throw new AnnouncementError("That announcement was already decided.");
  await emit(actor.id, "announcement.decided", "Announcement", id, { decision });
}

/** Published announcements for everyone, newest first; admins also get the queue; authors see their own pending and rejected ones. */
export async function listAnnouncements(limit = 50): Promise<{ published: AnnouncementView[]; waiting: AnnouncementView[]; mine: AnnouncementView[]; unread: number }> {
  const actor = await requireRole(...rolesFor("announcements.submit"));
  const isAdmin = can("announcements.publish", actor.role);
  const rows = await db.announcement.findMany({
    where: { OR: [{ state: "PUBLISHED" }, { authorId: actor.id }, ...(isAdmin ? [{ state: "PENDING" as const }] : [])] },
    orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
    take: limit * 2,
    include: { author: { select: { name: true } }, reads: { where: { userId: actor.id }, select: { userId: true } } },
  });
  const view = (r: (typeof rows)[number]): AnnouncementView => ({
    id: r.id, title: r.title, body: r.body, author: r.author.name, state: r.state, at: (r.publishedAt ?? r.createdAt).toISOString(),
    unread: r.state === "PUBLISHED" && r.authorId !== actor.id && r.reads.length === 0, decisionNote: r.decisionNote, mine: r.authorId === actor.id,
  });
  const all = rows.map(view);
  const published = all.filter((a) => a.state === "PUBLISHED").slice(0, limit);
  return {
    published,
    waiting: isAdmin ? all.filter((a) => a.state === "PENDING") : [],
    mine: all.filter((a) => a.mine && a.state !== "PUBLISHED"),
    unread: published.filter((a) => a.unread).length,
  };
}

export async function markAnnouncementsRead(ids: string[]): Promise<void> {
  const actor = await requireRole(...rolesFor("announcements.submit"));
  const clean = [...new Set(ids.filter((i) => typeof i === "string" && i.length <= 40))].slice(0, 100);
  if (!clean.length) return;
  const published = await db.announcement.findMany({ where: { id: { in: clean }, state: "PUBLISHED" }, select: { id: true } });
  if (!published.length) return;
  await db.announcementRead.createMany({ data: published.map((p) => ({ announcementId: p.id, userId: actor.id })), skipDuplicates: true });
}

/** For the sidebar badge. Never throws: a failure just hides the badge. */
export async function unreadAnnouncementCount(userId: string): Promise<number> {
  try {
    return await db.announcement.count({ where: { state: "PUBLISHED", authorId: { not: userId }, reads: { none: { userId } } } });
  } catch { return 0; }
}
