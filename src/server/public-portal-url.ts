// The company can configure the candidate-facing origin without changing staff links.
import { hostConfig, siteBase } from "@/lib/site-hosts";
import { primeSettings, readSetting, removeSetting, writeSetting } from "@/server/blobstore";

const KEY = ".candidate-portal-origin";

export function parsePortalOrigin(raw: string): string | null {
  const value = raw.trim();
  if (!value || /[\u0000-\u0020\u007f]/.test(value)) return null;
  try {
    const u = new URL(value);
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname);
    if ((u.protocol !== "https:" && !(local && u.protocol === "http:")) || u.username || u.password || u.pathname !== "/" || u.search || u.hash) return null;
    return u.origin;
  } catch { return null; }
}

export async function publicPortalBase(): Promise<string> {
  await primeSettings();
  const saved = readSetting(KEY);
  return (saved && parsePortalOrigin(saved)) || siteBase("public");
}

/** An empty value restores the deployment default. Does not configure DNS, HTTPS or routing. */
export async function savePortalOrigin(value: string): Promise<void> {
  if (!value.trim()) { await removeSetting(KEY); return; }
  const parsed = parsePortalOrigin(value);
  if (!parsed) throw new Error("Enter an HTTPS address without a path, or a localhost address for testing.");
  const hosts = hostConfig();
  if (hosts && new URL(parsed).host.toLowerCase() !== hosts.site) throw new Error("The address must match the public host configured on this server.");
  await writeSetting(KEY, parsed);
}
