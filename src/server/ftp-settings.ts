// The company's FTP server: where Orqestra can drop exports (for example the employee list).
// Settings live in the storage folder (mode 0600) because they hold a password, which is never
// sent back to the browser.
import { z } from "zod";
import { readSetting, writeSetting } from "@/server/blobstore";

const NAME = ".ftp-settings.json";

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
    const parsed = FtpSettingsSchema.safeParse(JSON.parse(readSetting(NAME) ?? "null"));
    return parsed.success ? parsed.data : null;
  } catch { return null; }
}

export async function saveFtpSettings(next: FtpSettings): Promise<void> {
  await writeSetting(NAME, JSON.stringify(FtpSettingsSchema.parse(next)));
}

/** The settings with the password removed: safe to send to the browser. */
export function publicFtpSettings(s: FtpSettings | null = readFtpSettings()) {
  return s ? { host: s.host, port: s.port, user: s.user ?? "", folder: s.folder, secure: s.secure, hasPassword: Boolean(s.pass) } : null;
}
