// Where files and settings live. By default on disk (a folder next to the app). With STORAGE_DRIVER=db they
// live in the database instead, for hosts such as Vercel whose disk is read-only or discarded between requests.
import { mkdir, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { db } from "@/server/db";
import { isSealed, seal, unseal } from "@/server/secret-box";

export const dbStorage = (): boolean => process.env.STORAGE_DRIVER === "db";
export const storageDir = (): string => process.env.STORAGE_DIR ?? path.join(/* turbopackIgnore: true */ process.cwd(), "storage");

function safeKey(key: string): string {
  const k = path.posix.normalize(key.replace(/\\/g, "/"));
  if (k.startsWith("..") || k.startsWith("/") || k.includes("\0")) throw new Error("invalid storage key");
  return k;
}

// ---- files ----

export async function putBlob(key: string, bytes: Uint8Array, opts: { private?: boolean } = {}): Promise<void> {
  const k = safeKey(key);
  if (dbStorage()) { const data = Buffer.from(bytes); await db.storedBlob.upsert({ where: { key: k }, create: { key: k, data }, update: { data } }); return; }
  await mkdir(path.dirname(path.join(storageDir(), k)), { recursive: true, ...(opts.private ? { mode: 0o700 } : {}) });
  await writeFile(path.join(/* turbopackIgnore: true */ storageDir(), k), bytes, opts.private ? { mode: 0o600 } : undefined);
}

export async function getBlob(key: string): Promise<Uint8Array> {
  const k = safeKey(key);
  if (dbStorage()) {
    const row = await db.storedBlob.findUnique({ where: { key: k }, select: { data: true } });
    if (!row) throw Object.assign(new Error("not found"), { code: "ENOENT" });
    return row.data;
  }
  return readFile(path.join(/* turbopackIgnore: true */ storageDir(), k));
}

export async function delBlob(key: string): Promise<void> {
  const k = safeKey(key);
  if (dbStorage()) { await db.storedBlob.deleteMany({ where: { key: k } }); return; }
  await rm(path.join(/* turbopackIgnore: true */ storageDir(), k), { force: true });
}

/** Keys that start with `prefix`, with their last-change time in ms. */
export async function listBlobs(prefix: string): Promise<{ key: string; mtimeMs: number }[]> {
  const p = safeKey(prefix.replace(/\/?$/, "/"));
  if (dbStorage()) return (await db.storedBlob.findMany({ where: { key: { startsWith: p } }, select: { key: true, updatedAt: true } })).map((r) => ({ key: r.key, mtimeMs: r.updatedAt.getTime() }));
  const dir = path.join(/* turbopackIgnore: true */ storageDir(), p);
  let names: string[] = [];
  try { names = await readdir(dir); } catch { return []; }
  const out: { key: string; mtimeMs: number }[] = [];
  for (const name of names) { const s = await stat(path.join(/* turbopackIgnore: true */ dir, name)).catch(() => null); if (s?.isFile()) out.push({ key: p + name, mtimeMs: s.mtimeMs }); }
  return out;
}

// ---- small settings files (FTP, mail, AI) ----
// Settings are read synchronously all over the app. On disk that is a plain read. In the database they are
// held in a short-lived in-memory copy that primeSettings() refreshes at the start of a request.

type Cache = { at: number; map: Map<string, string> };
const g = globalThis as unknown as { __orqSettings?: Cache };
const cache = (): Cache => (g.__orqSettings ??= { at: 0, map: new Map() });
const SETTINGS = "settings/";

// The settings that hold passwords or API keys are stored encrypted (see secret-box.ts).
const SEALED = new Set([".ai-settings.json", ".ftp-settings.json", ".mail-settings.json"]);

export async function primeSettings(force = false): Promise<void> {
  if (!dbStorage()) { await sealLegacySettings(); return; }
  const c = cache();
  if (!force && Date.now() - c.at < 3000) return;
  try {
    const rows = await db.storedBlob.findMany({ where: { key: { startsWith: SETTINGS } }, select: { key: true, data: true } });
    c.map = new Map(rows.map((r) => [r.key.slice(SETTINGS.length), Buffer.from(r.data).toString("utf8")]));
    c.at = Date.now();
    await sealLegacySettings();
  } catch { /* the database is not reachable yet (first-run): keep what we have */ }
}

const rawSetting = (name: string): string | null => {
  if (dbStorage()) return cache().map.get(name) ?? null;
  try { return readFileSync(path.join(/* turbopackIgnore: true */ storageDir(), name), "utf8"); } catch { return null; }
};

export function readSetting(name: string): string | null {
  const raw = rawSetting(name);
  return raw !== null && SEALED.has(name) ? unseal(raw) : raw;
}

/** Settings saved before encryption existed are sealed the first time they are seen. */
let sealing = false;
let sealedAt = 0;
async function sealLegacySettings(): Promise<void> {
  if (sealing || Date.now() - sealedAt < 60_000 || (process.env.AUTH_SECRET ?? "").length < 16) return;
  sealing = true; sealedAt = Date.now();
  try {
    for (const name of SEALED) {
      const raw = rawSetting(name);
      if (raw && !isSealed(raw)) await writeSetting(name, raw);
    }
  } catch { /* try again in a minute */ } finally { sealing = false; }
}

export async function writeSetting(name: string, plain: string): Promise<void> {
  const text = SEALED.has(name) ? seal(plain) : plain;
  if (dbStorage()) {
    const k = SETTINGS + name; const data = Buffer.from(text, "utf8");
    await db.storedBlob.upsert({ where: { key: k }, create: { key: k, data }, update: { data } });
    cache().map.set(name, text);
    return;
  }
  const file = path.join(/* turbopackIgnore: true */ storageDir(), name);
  mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  writeFileSync(`${file}.pending`, text, { mode: 0o600 });
  renameSync(`${file}.pending`, file);
}

export async function removeSetting(name: string): Promise<void> {
  if (dbStorage()) { await db.storedBlob.deleteMany({ where: { key: SETTINGS + name } }); cache().map.delete(name); return; }
  await rm(path.join(/* turbopackIgnore: true */ storageDir(), name), { force: true });
}
