// Local file storage for branding (logo). Owner: Person A.
// Development: a folder in the project. Production: STORAGE_DRIVER=s3 (Plan 3.1), not yet built.
import { mkdir, readFile, writeFile, rm } from "node:fs/promises";
import path from "node:path";

export function storageRoot(): string {
  return process.env.STORAGE_DIR ?? path.join(process.cwd(), "storage");
}

/** Replaces any previous logo. Returns the key stored in Organisation.logoPath. */
export async function saveLogo(bytes: Uint8Array, ext: "png" | "jpg" | "webp"): Promise<string> {
  const dir = path.join(storageRoot(), "branding");
  await mkdir(dir, { recursive: true });
  for (const old of ["png", "jpg", "webp"]) {
    await rm(path.join(dir, `logo.${old}`), { force: true });
  }
  const key = `branding/logo.${ext}`;
  await writeFile(path.join(storageRoot(), key), bytes);
  return key;
}

export async function readStored(key: string): Promise<Uint8Array> {
  const safe = path.normalize(key);
  if (safe.startsWith("..") || path.isAbsolute(safe)) throw new Error("invalid storage key");
  // The path is user data under the storage folder, not code: keep the bundler from tracing it.
  return readFile(path.join(/* turbopackIgnore: true */ storageRoot(), safe));
}

/** Removes the stored company logo, whatever its type. */
export async function removeLogo(): Promise<void> {
  const dir = path.join(storageRoot(), "branding");
  for (const ext of ["png", "jpg", "webp"]) await rm(path.join(dir, `logo.${ext}`), { force: true });
}
