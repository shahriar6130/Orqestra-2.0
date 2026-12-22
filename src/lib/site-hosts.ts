// Two front doors for one app. Staff (Super Admin, Admin, Employee) work on WORK_HOST, for example
// work.company.com. Everyone else (people looking for a job, applying, taking an interview) uses PUBLIC_HOST,
// for example company.com, which serves only /jobs and the candidate links. With neither set, nothing changes.
export type HostConfig = { work: string; site: string } | null;

const HOST = /^[a-z0-9]([a-z0-9.-]{0,251}[a-z0-9])?(:\d{1,5})?$/;

export function hostConfig(env: Record<string, string | undefined> = process.env): HostConfig {
  const work = env.WORK_HOST?.trim().toLowerCase();
  const site = env.PUBLIC_HOST?.trim().toLowerCase();
  if (!work || !site || work === site || !HOST.test(work) || !HOST.test(site)) return null;
  return { work, site };
}

/** Pages and APIs a visitor of the public host may use. Everything else belongs to the work host. */
export function isPublicPath(pathname: string): boolean {
  if (pathname === "/jobs" || pathname.startsWith("/jobs/")) return true;
  if (pathname === "/careers" || pathname.startsWith("/careers/")) return true;
  if (pathname.startsWith("/interview/")) return true; // the candidate's full-screen AI interview
  if (pathname.startsWith("/api/jobs/") || pathname.startsWith("/api/careers/") || pathname.startsWith("/api/branding/")) return true;
  if (pathname === "/api/health") return true;
  // The emailed "track your application" link: /portal/<long random token> (staff pages under /portal have short names).
  return /^\/portal\/[A-Za-z0-9_-]{30,}(\/.*)?$/.test(pathname);
}

export type HostDecision = { action: "next" } | { action: "redirect"; host: string; path: string } | { action: "notfound" };

/** What to do with a request for `pathname` that arrived on `host`. */
export function routeByHost(host: string | null, pathname: string, search: string, cfg: HostConfig): HostDecision {
  if (!cfg || !host) return { action: "next" };
  const h = host.toLowerCase();
  if (h === cfg.site) {
    if (pathname === "/") return { action: "redirect", host: cfg.site, path: "/jobs" };
    if (isPublicPath(pathname)) return { action: "next" };
    if (pathname.startsWith("/api/")) return { action: "notfound" };
    return { action: "redirect", host: cfg.work, path: `${pathname}${search}` };
  }
  if (h === cfg.work && (pathname === "/jobs" || pathname.startsWith("/jobs/") || pathname === "/careers" || pathname.startsWith("/careers/") || pathname.startsWith("/interview/") || /^\/portal\/[A-Za-z0-9_-]{30,}/.test(pathname))) {
    return { action: "redirect", host: cfg.site, path: `${pathname}${search}` };
  }
  return { action: "next" };
}

/** Absolute base for links in emails. Candidates get the public address, staff get the work address. */
export function siteBase(kind: "public" | "work", env: Record<string, string | undefined> = process.env): string {
  const app = (env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
  const cfg = hostConfig(env);
  if (!cfg) return app;
  const scheme = new URL(app).protocol;
  return `${scheme}//${kind === "public" ? cfg.site : cfg.work}`;
}

// ---- one address, two doors: "/" is the public portal and "/work" is the office ----
// Opt in with NEXT_PUBLIC_SITE_MODE=paths when there is no second host name. Staff pages keep their paths
// (/dashboard, /hiring ...); "/work" is where staff sign in, and "/work/<page>" is an alias for "/<page>".
// Written as a literal `process.env.NEXT_PUBLIC_SITE_MODE` so Next can inline it into browser code too.
export const pathMode = (env?: Record<string, string | undefined>): boolean => (env ? env.NEXT_PUBLIC_SITE_MODE : process.env.NEXT_PUBLIC_SITE_MODE) === "paths" && hostConfig(env ?? process.env) === null;

/** Where a signed-out member of staff is sent to sign in. */
export const staffEntry = (env?: Record<string, string | undefined>): string => (pathMode(env) ? "/work" : "/");

/** Where first-run setup lives: /work/setup when the public site owns "/". */
export const setupPath = (env?: Record<string, string | undefined>): string => (pathMode(env) ? "/work/setup" : "/setup");

export type PathDecision = { action: "next" } | { action: "rewrite"; to: string };

export function routeByPath(pathname: string): PathDecision {
  if (pathname === "/") return { action: "rewrite", to: "/jobs" };
  // Website Audience lives under /work in every deployment mode.
  if (pathname === "/work/audience" || pathname.startsWith("/work/audience/")) return { action: "next" };
  if (pathname.startsWith("/work/")) return { action: "rewrite", to: pathname.slice(5) };
  return { action: "next" };
}
