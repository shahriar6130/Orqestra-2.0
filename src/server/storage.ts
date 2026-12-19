// Storage for branding (logo) and other uploaded files. On disk by default; in the database with STORAGE_DRIVER=db
// (see blobstore.ts), which is what hosts without a writable disk, such as Vercel, use.
import path from "node:path";
import { delBlob, getBlob, putBlob, storageDir } from "@/server/blobstore";

export function storageRoot(): string {
  return storageDir();
}

/** Replaces any previous logo. Returns the key stored in Organisation.logoPath. */
export async function saveLogo(bytes: Uint8Array, ext: "png" | "jpg" | "webp"): Promise<string> {
  await removeLogo();
  const key = `branding/logo.${ext}`;
  await putBlob(key, bytes);
  return key;
}

export async function readStored(key: string): Promise<Uint8Array> {
  const safe = path.normalize(key);
  if (safe.startsWith("..") || path.isAbsolute(safe)) throw new Error("invalid storage key");
  return getBlob(safe);
}

/** Removes the stored company logo, whatever its type. */
export async function removeLogo(): Promise<void> {
  for (const ext of ["png", "jpg", "webp"]) await delBlob(`branding/logo.${ext}`);
}
