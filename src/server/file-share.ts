// File sharing between colleagues. The files live on the company FTP server (Settings), never in the
// database or on the web server's disk: Orqestra keeps who shared what with whom, and streams a
// file to a person only after checking that they are the sender or a recipient.
import { cleanShare, safeFileName, storedFileName, UPLOADS_PER_10_MIN } from "@/lib/file-share";
import { db } from "@/server/db";
import { ftpGet, ftpPut, ftpRemove, FtpUnavailable } from "@/server/ftp";
import { readFtpSettings } from "@/server/ftp-settings";
import { requireRole } from "@/server/guard";

export class ShareError extends Error {}

export const fileSharingReady = () => readFtpSettings() !== null;

export type SharedItem = { id: string; name: string; size: number; note: string | null; at: string; who: string; unseen: boolean };

export async function shareFile(input: { name: unknown; mime: unknown; bytes: Buffer; to: unknown; note: unknown }): Promise<string> {
  const me = await requireRole();
  if (!fileSharingReady()) throw new ShareError("File sharing needs an FTP server. Ask a Super Admin to set one up in Settings.");
  const clean = cleanShare({ size: input.bytes.length, to: input.to, note: input.note }, me.id);
  if (!clean.ok) throw new ShareError(clean.error);
  const found = await db.user.findMany({ where: { id: { in: clean.to }, active: true, onboardingPending: false }, select: { id: true } });
  if (found.length !== clean.to.length) throw new ShareError("One of the people you chose is not available.");
  const recent = await db.sharedFile.count({ where: { uploaderId: me.id, createdAt: { gte: new Date(Date.now() - 10 * 60_000) } } });
  if (recent >= UPLOADS_PER_10_MIN) throw new ShareError("You are sharing files very fast. Wait a few minutes.");
  const name = safeFileName(input.name);
  const mime = typeof input.mime === "string" && /^[\w.+-]+\/[\w.+-]+$/.test(input.mime) ? input.mime : "application/octet-stream";
  const row = await db.sharedFile.create({
    data: { name, storedName: "pending", size: input.bytes.length, mime, note: clean.note, uploaderId: me.id, recipients: { create: clean.to.map((userId) => ({ userId })) } },
    select: { id: true },
  });
  const storedName = storedFileName(row.id, name);
  try {
    await ftpPut(storedName, input.bytes);
    await db.sharedFile.update({ where: { id: row.id }, data: { storedName } });
  } catch (error) {
    await db.sharedFile.delete({ where: { id: row.id } }).catch(() => undefined);
    if (error instanceof FtpUnavailable) throw new ShareError(error.message);
    throw error;
  }
  return row.id;
}

export async function listShared(box: "received" | "sent"): Promise<SharedItem[]> {
  const me = await requireRole();
  if (box === "received") {
    const rows = await db.sharedFileRecipient.findMany({
      where: { userId: me.id, file: { removedAt: null, storedName: { not: "pending" } } }, orderBy: { file: { createdAt: "desc" } }, take: 200,
      select: { seenAt: true, file: { select: { id: true, name: true, size: true, note: true, createdAt: true, uploader: { select: { name: true } } } } },
    });
    return rows.map((r) => ({ id: r.file.id, name: r.file.name, size: r.file.size, note: r.file.note, at: r.file.createdAt.toISOString(), who: r.file.uploader.name, unseen: r.seenAt === null }));
  }
  const rows = await db.sharedFile.findMany({
    where: { uploaderId: me.id, removedAt: null, storedName: { not: "pending" } }, orderBy: { createdAt: "desc" }, take: 200,
    select: { id: true, name: true, size: true, note: true, createdAt: true, recipients: { select: { user: { select: { name: true } } } } },
  });
  return rows.map((r) => ({ id: r.id, name: r.name, size: r.size, note: r.note, at: r.createdAt.toISOString(), who: `To: ${r.recipients.map((x) => x.user.name).slice(0, 3).join(", ")}${r.recipients.length > 3 ? ` +${r.recipients.length - 3}` : ""}`, unseen: false }));
}

/** Opens a file for the sender or a recipient; null if it is not theirs or is gone. */
export async function openSharedFile(id: string) {
  const me = await requireRole();
  const file = await db.sharedFile.findUnique({ where: { id }, select: { name: true, storedName: true, size: true, removedAt: true, uploaderId: true, recipients: { where: { userId: me.id }, select: { userId: true } } } });
  if (!file || file.removedAt || file.storedName === "pending") return null;
  const isRecipient = file.recipients.length > 0;
  if (file.uploaderId !== me.id && !isRecipient) return null;
  const { stream, size } = await ftpGet(file.storedName);
  if (isRecipient) await db.sharedFileRecipient.updateMany({ where: { fileId: id, userId: me.id, seenAt: null }, data: { seenAt: new Date() } });
  return { name: file.name, size, stream };
}

/** Only the person who shared a file can take it back. */
export async function removeSharedFile(id: string): Promise<void> {
  const me = await requireRole();
  const file = await db.sharedFile.findUnique({ where: { id }, select: { uploaderId: true, storedName: true, removedAt: true } });
  if (!file || file.uploaderId !== me.id || file.removedAt) return;
  await db.sharedFile.update({ where: { id }, data: { removedAt: new Date() } });
  await ftpRemove(file.storedName);
}

/** For the sidebar badge. Never throws. */
export async function unseenFileCount(userId: string): Promise<number> {
  try { return await db.sharedFileRecipient.count({ where: { userId, seenAt: null, file: { removedAt: null, storedName: { not: "pending" } } } }); } catch { return 0; }
}
