// Encrypts the settings files that hold passwords and API keys (AI, FTP, email) before they are stored, so a copy of the
// database or the storage folder does not reveal them. AES-256-GCM, the key derived from AUTH_SECRET.
// If AUTH_SECRET changes, those saved settings cannot be opened any more: they read as "not set" and are asked for again.
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";

const PREFIX = "enc:v1:";

function key(env: Record<string, string | undefined>): Buffer | null {
  const secret = env.AUTH_SECRET;
  if (!secret || secret.length < 16) return null;
  return Buffer.from(hkdfSync("sha256", secret, "orqestra", "settings-v1", 32));
}

export const isSealed = (text: string): boolean => text.startsWith(PREFIX);

/** Encrypts, or returns the text unchanged when there is no usable AUTH_SECRET. */
export function seal(text: string, env: Record<string, string | undefined> = process.env): string {
  const k = key(env);
  if (!k) return text;
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", k, iv);
  const body = Buffer.concat([c.update(text, "utf8"), c.final()]);
  return `${PREFIX}${iv.toString("base64")}.${c.getAuthTag().toString("base64")}.${body.toString("base64")}`;
}

/** Plain text passes through; sealed text is opened, or null when the key is missing or wrong. */
export function unseal(text: string, env: Record<string, string | undefined> = process.env): string | null {
  if (!isSealed(text)) return text;
  const k = key(env);
  if (!k) return null;
  try {
    const [iv, tag, body] = text.slice(PREFIX.length).split(".").map((p) => Buffer.from(p, "base64"));
    if (!iv || !tag || !body) return null;
    const d = createDecipheriv("aes-256-gcm", k, iv);
    d.setAuthTag(tag);
    return Buffer.concat([d.update(body), d.final()]).toString("utf8");
  } catch { return null; }
}
