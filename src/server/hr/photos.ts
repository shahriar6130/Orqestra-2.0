// Issue #18: employee profile photos. One small image per employee, stored under
// <STORAGE_DIR>/employee-photos/<workspace>/<employeeId>.<ext> (no database column; the file is the record).
// Only HR Admins and the Super Admin can add or remove a photo; any signed-in person can see it.
// The browser shrinks the picture first (compressImage); the server still checks size and type.
import path from "node:path";
import { rolesFor } from "@/lib/roles";
import { MIME_FOR, sniffLogo } from "@/lib/setup-schema";
import { db } from "@/server/db";
import { emit } from "@/server/events";
import { requireRole } from "@/server/guard";
import { delBlob, listBlobs, putBlob } from "@/server/blobstore";
import { readStored } from "@/server/storage";
import { getWorkspace } from "@/server/workspace";

export const PHOTO_MAX_BYTES = 512 * 1024;
const EXTS = ["png", "jpg", "webp"] as const;
const ID = /^[a-z0-9]{10,40}$/i;

export class PhotoError extends Error {}

const folderKey = () => `employee-photos/${getWorkspace()}`;

async function removeFiles(employeeId: string): Promise<void> {
  for (const ext of EXTS) await delBlob(`${folderKey()}/${employeeId}.${ext}`);
}

async function requireEmployee(employeeId: string): Promise<void> {
  if (!ID.test(employeeId)) throw new PhotoError("Employee not found.");
  const found = await db.employee.findUnique({ where: { id: employeeId }, select: { id: true } });
  if (!found) throw new PhotoError("Employee not found.");
}

export async function saveEmployeePhoto(employeeId: string, bytes: Uint8Array): Promise<void> {
  const actor = await requireRole(...rolesFor("employees.manage"));
  await requireEmployee(employeeId);
  if (bytes.length === 0) throw new PhotoError("Choose a picture first.");
  if (bytes.length > PHOTO_MAX_BYTES) throw new PhotoError("That picture is too large. Use one under 512 KB.");
  const kind = sniffLogo(bytes);
  if (!kind) throw new PhotoError("Use a PNG, JPEG or WebP picture.");
  await removeFiles(employeeId);
  await putBlob(`${folderKey()}/${employeeId}.${kind}`, bytes);
  await emit(actor.id, "employee.updated", "Employee", employeeId, { fields: ["photo"] });
}

export async function removeEmployeePhoto(employeeId: string): Promise<void> {
  const actor = await requireRole(...rolesFor("employees.manage"));
  await requireEmployee(employeeId);
  await removeFiles(employeeId);
  await emit(actor.id, "employee.updated", "Employee", employeeId, { fields: ["photo"], removed: true });
}

/** Photo URLs (with a version so a new photo shows at once) for the employees that have one. */
export async function employeePhotoUrls(): Promise<Map<string, string>> {
  const urls = new Map<string, string>();
  for (const { key, mtimeMs } of await listBlobs(folderKey())) {
    const [id, ext] = key.slice(folderKey().length + 1).split(".");
    if (ID.test(id) && EXTS.includes(ext as (typeof EXTS)[number])) urls.set(id, `/api/employees/${id}/photo?v=${Math.floor(mtimeMs)}`);
  }
  return urls;
}

export async function employeePhotoUrl(employeeId: string): Promise<string | null> {
  return (await employeePhotoUrls()).get(employeeId) ?? null;
}

/** The stored photo, for the image route. Callers check that someone is signed in. */
export async function readEmployeePhoto(employeeId: string): Promise<{ bytes: Uint8Array; type: string } | null> {
  if (!ID.test(employeeId)) return null;
  for (const ext of EXTS) {
    const key = path.join("employee-photos", getWorkspace(), `${employeeId}.${ext}`);
    const bytes = await readStored(key).catch(() => null);
    const kind = bytes ? sniffLogo(bytes) : null;
    if (bytes && kind) return { bytes, type: MIME_FOR[kind] };
  }
  return null;
}
