// Copies the marketing site (website/) into public/welcome/ so the Vercel demo can show it at "/".
// The copy points every asset at /welcome/assets/... because the page is served from "/" by src/proxy.ts.
// Cloudflare Pages keeps deploying website/ as-is. Run after changing anything in website/:  node scripts/sync-welcome.mjs
import { cpSync, rmSync, readFileSync, writeFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const src = "website", out = "public/welcome";
rmSync(out, { recursive: true, force: true });
cpSync(src, out, { recursive: true });
for (const f of ["_headers", "404.html"]) rmSync(join(out, f), { force: true });

const fix = (s) => s.replace(/(["'(=])\/?assets\//g, "$1/welcome/assets/");
const walk = (d) => readdirSync(d).forEach((n) => {
  const p = join(d, n);
  if (statSync(p).isDirectory()) return walk(p);
  if (/\.(html|css|js)$/.test(n)) writeFileSync(p, fix(readFileSync(p, "utf8")));
});
walk(out);
console.log("public/welcome updated");
