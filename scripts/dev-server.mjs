// Used by `tauri dev` (beforeDevCommand): makes sure the web app is running on port 3000.
// If something already answers there, it does nothing and exits; otherwise it starts the app and keeps it
// running until Tauri stops it.
//
// Which way it starts matters a lot for speed:
//   - production (`next build` once, then `next start`): about 0.3 GB of memory, pages answer in milliseconds;
//   - development (`next dev`): compiles every page on first visit and grows past 1 GB, which is what makes a
//     desktop window feel slow. It is only needed for the very first company setup (the setup screen that chooses
//     the database works in development mode only).
// So: production once the company is set up (the chosen database is remembered in storage/.office-database),
// development before that. Override with ORQESTRA_MODE=prod or ORQESTRA_MODE=dev.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, readdirSync, statSync } from "node:fs";
import net from "node:net";
import path from "node:path";

const PORT = Number(process.env.PORT ?? 3000);
const DIST = process.env.NEXT_DIST_DIR ?? ".next";

function listening() {
  return new Promise((resolve) => {
    const s = net.connect({ port: PORT, host: "127.0.0.1" });
    s.once("connect", () => (s.destroy(), resolve(true)));
    s.once("error", () => resolve(false));
  });
}

/** Newest modification time under the folders and files the build is made from. */
function newestSource() {
  let newest = 0;
  const walk = (entry) => {
    let st; try { st = statSync(entry); } catch { return; }
    if (st.isDirectory()) { for (const name of readdirSync(entry)) if (name !== "node_modules" && name !== ".next") walk(path.join(entry, name)); }
    else newest = Math.max(newest, st.mtimeMs);
  };
  for (const e of ["src", "prisma", "public", "package.json", "next.config.ts", "postcss.config.mjs", "tsconfig.json", "scripts/dev-server.mjs"]) walk(e);
  return newest;
}

const setupDone = existsSync(path.join(process.env.STORAGE_DIR ?? "storage", ".office-database"));
const mode = process.env.ORQESTRA_MODE === "dev" || process.env.ORQESTRA_MODE === "prod" ? process.env.ORQESTRA_MODE : setupDone ? "prod" : "dev";

if (await listening()) {
  console.log(`[orqestra] web app already running on port ${PORT}`);
  process.exit(0);
}

// Prisma 7 does not regenerate its client on install, and this launcher bypasses the
// npm "predev" hook, so regenerate here: a client left over from an older schema
// fails at runtime (for example "Unknown argument authVersion" at sign-in).
const generated = spawnSync("npx", ["prisma", "generate"], { stdio: "inherit" });
if (generated.status !== 0) {
  console.error("[orqestra] prisma generate failed; not starting the web app");
  process.exit(generated.status ?? 1);
}

// Same as `npm run dev`: the desktop app is a local installation, so it may choose its local
// database and reach AI services on this computer (issues #8, #12). The server still checks
// that each request is a development request from loopback before allowing either.
// The desktop app is for staff, so "/" must be the sign-in page, not the public jobs site that NEXT_PUBLIC_SITE_MODE=paths
// (a website setting in .env) would show there. A variable set here wins over .env. Set ORQESTRA_SITE_MODE to override.
const env = { ...process.env, ORQESTRA_LOCAL_SETUP: process.env.ORQESTRA_LOCAL_SETUP ?? "1", NEXT_TELEMETRY_DISABLED: "1", NEXT_PUBLIC_SITE_MODE: process.env.ORQESTRA_SITE_MODE ?? "office" };

if (mode === "prod") {
  let built = 0; try { built = statSync(path.join(DIST, "BUILD_ID")).mtimeMs; } catch { /* never built */ }
  if (!built || newestSource() > built) {
    console.log("[orqestra] building the app (once, after an update; about a minute)");
    const b = spawnSync("npx", ["next", "build"], { stdio: "inherit", env });
    if (b.status !== 0) { console.error("[orqestra] build failed; falling back to development mode"); process.env.ORQESTRA_MODE = "dev"; }
  }
}
const run = mode === "prod" && process.env.ORQESTRA_MODE !== "dev" ? "start" : "dev";
console.log(`[orqestra] starting the web app on port ${PORT} (${run === "start" ? "production: fast" : "development"})`);
const child = spawn("npx", ["next", run, "--hostname", "127.0.0.1", "-p", String(PORT)], { stdio: "inherit", env });
const stop = () => child.kill("SIGTERM");
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
process.on("exit", stop);
child.on("exit", (code) => process.exit(code ?? 0));
