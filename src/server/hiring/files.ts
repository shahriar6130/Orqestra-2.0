// Resume storage under hiring/. Same storage as src/server/storage.ts (disk, or the database with STORAGE_DRIVER=db).
import { randomUUID } from "node:crypto";
import path from "node:path";
import { delBlob, putBlob } from "@/server/blobstore";
import { readStored } from "@/server/storage";
import type { UploadExt } from "./intake";

export async function saveResume(bytes: Uint8Array, ext: UploadExt): Promise<string> {
  const key = `hiring/${randomUUID()}.${ext}`;
  await putBlob(key, bytes);
  return key;
}

export async function removeResume(key: string): Promise<void> {
  const safe = path.normalize(key);
  if (!safe.startsWith("hiring") || safe.includes("..")) return;
  await delBlob(safe);
}

export const readResume = readStored;
