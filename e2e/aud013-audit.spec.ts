// Opt-in evidence collection; findings are recorded for human review, not silently fixed.
import AxeBuilder from "@axe-core/playwright";
import { createHash, randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { createClient } from "../src/server/db";
import { BASE, enabled, launch, settled, signedIn, USERS } from "./helpers";

const output = process.env.AUD013_OUTPUT_DIR;
const routes = [
  "/dashboard", "/employees", "/employees/new", "/departments", "/attendance", "/leave", "/leave/team",
  "/exit", "/exit/new", "/hiring", "/hiring/jobs/new", "/agents", "/agents/studio", "/inbox",
  "/reports", "/settings", "/settings/data", "/portal", "/portal/attendance", "/portal/leave", "/portal/tasks",
];

describe.skipIf(!enabled || !output)("AUD-013 evidence collection", () => {
  it("records desktop and mobile screenshots and axe findings for showcase pages", async () => {
    const db = createClient(process.env.DATABASE_URL!);
    const browser = await launch();
    const records: unknown[] = [];
    const errors: string[] = [];
    await mkdir(output!, { recursive: true });
    try {
      const application = await db.application.findFirstOrThrow();
      const token = randomBytes(32).toString("base64url");
      await db.loginToken.create({ data: { kind: "PORTAL", applicationId: application.id, tokenHash: createHash("sha256").update(token).digest("hex"), expiresAt: new Date(Date.now() + 3_600_000) } });
      const { ctx, page } = await signedIn(browser, USERS.owner);
      await page.close();
      const publicContext = await browser.newContext({ reducedMotion: "reduce" });
      try {
        for (const viewport of [{ name: "desktop", width: 1280, height: 800 }, { name: "mobile", width: 390, height: 844 }]) {
          const entries = [...routes.map((route) => ({ route, context: ctx })),
            ...["/", "/employee", "/admin", "/super-admin", "/careers", "/careers?lang=bn", `/portal/${token}`].map((route) => ({ route, context: publicContext }))];
          for (const { route, context } of entries) {
            const label = route.startsWith("/portal/") && route.includes(token) ? "/candidate-portal" : route;
            const target = await context.newPage();
            try {
              await target.setViewportSize(viewport);
              const response = await target.goto(`${BASE}${route}`, { waitUntil: "domcontentloaded", timeout: 45_000 });
              await settled(target);
              await target.locator("main").first().waitFor({ timeout: 20_000 });
              await target.waitForFunction(() => Boolean(document.querySelector("main")?.innerText.trim()), null, { timeout: 20_000 });
              if (route === "/hiring/jobs/new") await target.getByLabel("Job title").waitFor({ timeout: 20_000 });
              await target.waitForTimeout(250);
              await target.evaluate(() => document.fonts.ready);
              const dimensions = await target.evaluate(() => ({ width: innerWidth, documentWidth: document.documentElement.scrollWidth }));
              const axe = await new AxeBuilder({ page: target }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
              const violations = axe.violations.map((v) => ({ id: v.id, impact: v.impact, description: v.help, nodes: v.nodes.map((n) => ({ target: n.target, summary: n.failureSummary })) }));
              const file = `${viewport.name}-${label.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "") || "home"}.png`;
              await target.screenshot({ path: path.join(output!, file), fullPage: true, animations: "disabled" });
              records.push({ route: label, viewport: viewport.name, status: response?.status(), actualPath: new URL(target.url()).pathname.replace(token, "[token]"), dimensions, violations, screenshot: file });
            } catch (error) {
              const message = String(error).replaceAll(token, "[token]");
              errors.push(`${viewport.name} ${label}: ${message}`);
              records.push({ route: label, viewport: viewport.name, error: message });
            } finally { await target.close(); }
          }
        }
      } finally { await ctx.close(); await publicContext.close(); }
    } finally {
      await writeFile(path.join(output!, "audit.json"), JSON.stringify(records, null, 2));
      await browser.close(); await db.$disconnect();
    }
    expect(records.length).toBe(56);
    expect(errors).toEqual([]);
  }, 600_000);
});
