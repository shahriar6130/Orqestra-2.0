// The company's FTP server: where Orqestra can drop exports (for example the employee list).
// Settings live in the storage folder (mode 0600) because they hold a password, which is never
// sent back to the browser.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";

const storageRoot = () => process.env.STORAGE_DIR ?? path.join(/* turbopackIgnore: true */ process.cwd(), "storage");
const settingsFile = () => path.join(/* turbopackIgnore: true */ storageRoot(), ".ftp-settings.json");

const HOST = /^[a-zA-Z0-9]([a-zA-Z0-9.-]{0,251}[a-zA-Z0-9])?$/;
// A folder on the server: letters, digits and a few separators; no "..", no control characters.
const FOLDER = /^(?!.*\.\.)[\w ./-]{0,200}$/;

export const FtpSettingsSchema = z.object({
  host: z.string().trim().regex(HOST, "Enter the FTP server's host name or IP address."),
  port: z.number().int().min(1).max(65535),
  user: z.string().trim().max(200).optional(),
  pass: z.string().max(500).optional(),
  folder: z.string().trim().regex(FOLDER, "Use a plain folder path such as /exports.").default("/"),
  secure: z.enum(["no", "explicit", "implicit"]).default("no"),
});
export type FtpSettings = z.infer<typeof FtpSettingsSchema>;

export function readFtpSettings(): FtpSettings | null {
  try {
    const parsed = FtpSettingsSchema.safeParse(JSON.parse(readFileSync(settingsFile(), "utf8")));
    return parsed.success ? parsed.data : null;
  } catch { return null; }
}

export function saveFtpSettings(next: FtpSettings): void {
  const value = FtpSettingsSchema.parse(next);
  const file = settingsFile();
  mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  writeFileSync(`${file}.pending`, JSON.stringify(value), { mode: 0o600 });
  renameSync(`${file}.pending`, file);
}

/** The settings with the password removed: safe to send to the browser. */
export function publicFtpSettings(s: FtpSettings | null = readFtpSettings()) {
  return s ? { host: s.host, port: s.port, user: s.user ?? "", folder: s.folder, secure: s.secure, hasPassword: Boolean(s.pass) } : null;
}
