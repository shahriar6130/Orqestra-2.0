import { randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";

// AUTH_SECRET and CRON_SECRET, made by the installation itself when the person installing did not set them.
// They are kept in <STORAGE_DIR>/.secrets.json (mode 0600), next to the other private files, so they survive restarts.
// Anything set in the environment wins. Not used on Vercel or with STORAGE_DRIVER=db: there the disk is not durable
// (a new secret on every start would sign everyone out), so those installs set them as environment variables.
type Secrets = { AUTH_SECRET: string; CRON_SECRET: string };

const file = () => path.join(/* turbopackIgnore: true */ process.env.STORAGE_DIR ?? path.join(/* turbopackIgnore: true */ process.cwd(), "storage"), ".secrets.json");
export const canKeepSecrets = (): boolean => !process.env.VERCEL && process.env.STORAGE_DRIVER !== "db";

const valid = (v: unknown, min: number): v is string => typeof v === "string" && v.length >= min;

export function ownSecrets(): Partial<Secrets> {
  if (!canKeepSecrets()) return {};
  let saved: Partial<Secrets> = {};
  try { saved = JSON.parse(readFileSync(file(), "utf8")) as Partial<Secrets>; }
  catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") saved = {}; }
  const next: Secrets = {
    AUTH_SECRET: valid(saved.AUTH_SECRET, 32) ? saved.AUTH_SECRET : randomBytes(32).toString("hex"),
    CRON_SECRET: valid(saved.CRON_SECRET, 24) ? saved.CRON_SECRET : randomBytes(24).toString("hex"),
  };
  if (next.AUTH_SECRET !== saved.AUTH_SECRET || next.CRON_SECRET !== saved.CRON_SECRET) {
    try {
      mkdirSync(path.dirname(file()), { recursive: true, mode: 0o700 });
      const tmp = `${file()}.${process.pid}.tmp`;
      writeFileSync(tmp, JSON.stringify(next), { mode: 0o600 });
      renameSync(tmp, file());
    } catch { /* read-only disk: fall through; the values still work for this run, and the error below names what to set */ }
  }
  return next;
}
