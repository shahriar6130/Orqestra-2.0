// One PostgreSQL connection URL, pasted from anywhere: a local database, Neon, Supabase, Railway, RDS, or any other host.
// Pure, so the setup form (browser) and the server share it.

const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);
export const isLoopbackHost = (hostname: string): boolean => LOOPBACK.has(hostname.toLowerCase());

/** The only options that may ride on the URL. Anything else (host=, sslrootcert=, ...) could redirect the connection. */
const ALLOWED_QUERY = new Set(["sslmode", "channel_binding", "connect_timeout", "application_name", "pgbouncer", "schema"]);
const SSL_MODES = new Set(["disable", "allow", "prefer", "require", "verify-ca", "verify-full", "no-verify"]);

/**
 * Accepts what people really paste: the bare URL, a quoted URL, `DATABASE_URL=...`, or the `psql '...'` line a host's
 * dashboard shows. Returns a clean `postgresql://` URL, or null when it is not a usable PostgreSQL URL.
 * A remote database gets `sslmode=require` when the URL names none, because hosted databases refuse plain connections.
 */
export function cleanDatabaseUrl(input: string): string | null {
  let raw = input.trim();
  if (!raw || raw.length > 4096) return null;
  raw = raw.replace(/^(?:export\s+)?DATABASE_URL\s*=\s*/i, "").replace(/^psql\s+/i, "").trim().replace(/^['"`]+|['"`;]+$/g, "").trim();
  try {
    const u = new URL(raw.replace(/^postgres:\/\//i, "postgresql://"));
    if (u.protocol !== "postgresql:" || !u.hostname || u.hash) return null;
    for (const [key, value] of u.searchParams) {
      if (!ALLOWED_QUERY.has(key)) return null;
      if (key === "sslmode" && !SSL_MODES.has(value)) return null;
    }
    const db = decodeURIComponent(u.pathname.slice(1));
    if (!/^[a-zA-Z0-9_.-]{1,63}$/.test(db)) return null;
    // On this computer a bare "postgres" database is the maintenance one, never a company's.
    if (isLoopbackHost(u.hostname) && ["postgres", "template0", "template1"].includes(db.toLowerCase())) return null;
    if (!isLoopbackHost(u.hostname) && !u.searchParams.has("sslmode")) u.searchParams.set("sslmode", "require");
    return u.toString();
  } catch { return null; }
}

/**
 * Providers that put a connection pooler in front of the database (Neon's "-pooler" host, PgBouncer) cannot run schema
 * migrations through it. This is the same database by its direct address, used only while the tables are created.
 */
export function directDatabaseUrl(url: string): string {
  try {
    const u = new URL(url);
    u.hostname = u.hostname.replace(/-pooler(?=\.)/, "");
    u.searchParams.delete("pgbouncer");
    return u.toString();
  } catch { return url; }
}

/** The URL with its password hidden, for showing on screen. */
export function maskDatabaseUrl(url: string): string {
  try {
    const u = new URL(url);
    if (u.password) u.password = "•••";
    return decodeURIComponent(u.toString());
  } catch { return url; }
}

/** "host/database" and whether it is on this computer, for messages. Never the user name or password. */
export function describeTarget(url: string): { host: string; database: string; local: boolean } | null {
  try {
    const u = new URL(url);
    return { host: u.hostname, database: decodeURIComponent(u.pathname.slice(1)), local: isLoopbackHost(u.hostname) };
  } catch { return null; }
}
