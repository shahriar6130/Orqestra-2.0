import { PassThrough, Readable } from "node:stream";
import { Client } from "basic-ftp";
import { readFtpSettings, type FtpSettings } from "@/server/ftp-settings";

export type FtpResult = { ok: true; detail: string } | { ok: false; detail: string };

async function connect(s: FtpSettings): Promise<Client> {
  const client = new Client(10_000);
  try {
    await client.access({
      host: s.host, port: s.port, user: s.user || "anonymous", password: s.pass || "anonymous@",
      secure: s.secure === "no" ? false : s.secure === "implicit" ? "implicit" : true,
      secureOptions: { rejectUnauthorized: false }, // company servers often use self-signed certificates
    });
    return client;
  } catch (error) { client.close(); throw error; }
}

function explain(error: unknown): string {
  const e = error as { code?: string; message?: string };
  if (e.code === "ECONNREFUSED") return "The FTP server refused the connection. Check the host and port.";
  if (e.code === "ENOTFOUND") return "That host name was not found.";
  if (e.code === "ETIMEDOUT" || /timeout/i.test(e.message ?? "")) return "The FTP server did not answer in time.";
  if (/530|login/i.test(e.message ?? "")) return "The FTP server rejected the user name or password.";
  return `FTP failed: ${(e.message ?? "unknown error").slice(0, 160)}`;
}

/** Connects, signs in and opens the folder, then disconnects. */
export async function checkFtpServer(settings: FtpSettings | null = readFtpSettings()): Promise<FtpResult> {
  if (!settings) return { ok: false, detail: "No FTP server is saved yet." };
  let client: Client | undefined;
  try {
    client = await connect(settings);
    await client.ensureDir(settings.folder || "/");
    return { ok: true, detail: `Connected to ${settings.host}:${settings.port} and opened ${settings.folder || "/"}.` };
  } catch (error) { return { ok: false, detail: explain(error) }; }
  finally { client?.close(); }
}

/** Uploads a text file into the saved folder. */
export async function uploadToFtp(name: string, content: string, settings: FtpSettings | null = readFtpSettings()): Promise<FtpResult> {
  if (!settings) return { ok: false, detail: "No FTP server is saved yet." };
  if (!/^[\w.-]{1,120}$/.test(name)) return { ok: false, detail: "That file name is not allowed." };
  let client: Client | undefined;
  try {
    client = await connect(settings);
    await client.ensureDir(settings.folder || "/");
    await client.uploadFrom(Readable.from([Buffer.from(content, "utf8")]), name);
    return { ok: true, detail: `Uploaded ${name} to ${settings.host}${settings.folder === "/" ? "" : settings.folder}.` };
  } catch (error) { return { ok: false, detail: explain(error) }; }
  finally { client?.close(); }
}

// ---------- file sharing helpers ----------

const shareDir = (s: FtpSettings) => `${(s.folder || "/").replace(/\/+$/, "")}/orqestra-share`;

export class FtpUnavailable extends Error {}

/** Stores a file in the share folder on the FTP server. */
export async function ftpPut(name: string, data: Buffer, settings: FtpSettings | null = readFtpSettings()): Promise<void> {
  if (!settings) throw new FtpUnavailable("No FTP server is saved yet.");
  let client: Client | undefined;
  try {
    client = await connect(settings);
    await client.ensureDir(shareDir(settings));
    await client.uploadFrom(Readable.from([data]), name);
  } catch (error) { throw new FtpUnavailable(explain(error)); }
  finally { client?.close(); }
}

/** Opens a stored file for download. Throws FtpUnavailable if it is gone or the server is down. */
export async function ftpGet(name: string, settings: FtpSettings | null = readFtpSettings()): Promise<{ stream: Readable; size: number }> {
  if (!settings) throw new FtpUnavailable("No FTP server is saved yet.");
  let client: Client | undefined;
  try {
    client = await connect(settings);
    const path = `${shareDir(settings)}/${name}`;
    const size = await client.size(path); // throws if the file is missing
    const stream = new PassThrough();
    const done = client;
    done.downloadTo(stream, path).catch((error) => stream.destroy(error as Error)).finally(() => done.close());
    return { stream, size };
  } catch (error) { client?.close(); throw new FtpUnavailable(explain(error)); }
}

/** Removes a stored file. Best effort: a missing file is not an error. */
export async function ftpRemove(name: string, settings: FtpSettings | null = readFtpSettings()): Promise<void> {
  if (!settings) return;
  let client: Client | undefined;
  try { client = await connect(settings); await client.remove(`${shareDir(settings)}/${name}`, true); }
  catch { /* already gone or the server is down; the record is hidden either way */ }
  finally { client?.close(); }
}
