import AxeBuilder from "@axe-core/playwright";
import { createHash, randomBytes } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Browser, Locator, Page } from "playwright";
import { createClient } from "../src/server/db";
import { BASE, enabled, launch, settled, signedIn, USERS } from "./helpers";

async function inspectPage(page: Page, route: string) {
  await page.goto(`${BASE}${route}`, { waitUntil: "domcontentloaded" });
  await settled(page);
  await page.locator("main").first().waitFor();
  const viewport = await page.evaluate(() => ({ width: innerWidth, document: document.documentElement.scrollWidth }));
  expect(viewport.document, `${route}: horizontal document overflow`).toBeLessThanOrEqual(viewport.width);
  const findings = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(findings.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${route}: ${v.id}: ${v.nodes.map((n) => `${n.target.join(" ")} ${n.failureSummary}`).join(", ")}`)).toEqual([]);
  // Traverse by keyboard until three distinct controls in the main content receive focus.
  const seen = new Set<string>();
  for (let i = 0; i < 120 && seen.size < 3; i++) {
    await page.keyboard.press("Tab");
    const state = await page.evaluate(() => {
      const element = document.activeElement as HTMLElement | null;
      if (!element?.closest("main") || element === document.body) return null;
      const style = getComputedStyle(element);
      return { key: `${element.tagName}:${element.id}:${element.getAttribute("href")}:${element.getAttribute("name")}:${element.textContent?.trim().slice(0, 40)}`, visible: element.matches(":focus-visible"), outline: style.outlineStyle, width: style.outlineWidth, shadow: style.boxShadow };
    });
    if (state && !seen.has(state.key)) {
      expect(state.visible, `${route}: ${state.key} lacks focus-visible`).toBe(true);
      expect(state.outline !== "none" && state.width !== "0px" || state.shadow !== "none", `${route}: ${state.key} has no visible focus outline or shadow`).toBe(true);
      seen.add(state.key);
    }
  }
  expect(seen.size, `${route}: fewer than three keyboard-reachable controls`).toBeGreaterThanOrEqual(3);
}

async function tabTo(page: Page, target: Locator) {
  for (let i = 0; i < 120; i++) {
    if (await target.evaluate((element) => element === document.activeElement)) return;
    await page.keyboard.press("Tab");
  }
  throw new Error("Target was not reachable by keyboard");
}

describe.skipIf(!enabled)("Day 2 accessibility and language", () => {
  let browser: Browser;
  const db = createClient(process.env.DATABASE_URL ?? "postgresql://unused");
  beforeAll(async () => {
    const url = new URL(process.env.DATABASE_URL!);
    if (!["127.0.0.1", "localhost"].includes(url.hostname) || !url.pathname.startsWith("/orqestra_e2e_")) throw new Error("Requires a disposable E2E database");
    browser = await launch();
  });
  afterAll(async () => { await browser?.close(); await db.$disconnect(); });

  it("checks keyboard focus, axe and responsive width on the showcase routes", async () => {
    const app = await db.application.findFirstOrThrow();
    const token = randomBytes(32).toString("base64url");
    await db.loginToken.create({ data: { kind: "PORTAL", applicationId: app.id, tokenHash: createHash("sha256").update(token).digest("hex"), expiresAt: new Date(Date.now() + 3_600_000) } });
    const owner = await signedIn(browser, USERS.owner);
    const publicContext = await browser.newContext({ reducedMotion: "reduce" });
    try {
      for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
        await owner.page.setViewportSize(viewport);
        for (const route of ["/dashboard", "/settings", "/agents/studio", "/hiring"]) await inspectPage(owner.page, route);
        const page = await publicContext.newPage();
        await page.setViewportSize(viewport);
        try {
          await inspectPage(page, "/super-admin");
          await inspectPage(page, `/portal/${token}`);
        } finally { await page.close(); }
      }
    } finally { await owner.ctx.close(); await publicContext.close(); }
  }, 240_000);

  it("renders Bangla portal text with the bundled Bengali typeface", async () => {
    const app = await db.application.findFirstOrThrow();
    const token = randomBytes(32).toString("base64url");
    await db.loginToken.create({ data: { kind: "PORTAL", applicationId: app.id, tokenHash: createHash("sha256").update(token).digest("hex"), expiresAt: new Date(Date.now() + 3_600_000) } });
    const ctx = await browser.newContext();
    try {
      const page = await ctx.newPage();
      await page.goto(`${BASE}/portal/${token}?lang=bn`);
      const heading = page.locator("main h2").first();
      await heading.waitFor();
      expect(await page.locator("main").getAttribute("lang")).toBe("bn");
      expect(await heading.innerText()).toMatch(/[\u0980-\u09ff]/);
      await page.evaluate(() => document.fonts.ready);
      const cdp = await ctx.newCDPSession(page);
      await cdp.send("DOM.enable"); await cdp.send("CSS.enable");
      const { root } = await cdp.send("DOM.getDocument");
      const { nodeId } = await cdp.send("DOM.querySelector", { nodeId: root.nodeId, selector: "main h2" });
      const fonts = await cdp.send("CSS.getPlatformFontsForNode", { nodeId });
      expect(fonts.fonts.some((font) => font.familyName.includes("Noto Sans Bengali") && font.glyphCount > 0)).toBe(true);
    } finally { await ctx.close(); }
  });

  it("operates sign-in controls and the candidate withdrawal dialog with the keyboard", async () => {
    const app = await db.application.findFirstOrThrow({ where: { stage: { not: "REJECTED" } } });
    const token = randomBytes(32).toString("base64url");
    await db.loginToken.create({ data: { kind: "PORTAL", applicationId: app.id, tokenHash: createHash("sha256").update(token).digest("hex"), expiresAt: new Date(Date.now() + 3_600_000) } });
    const ctx = await browser.newContext({ reducedMotion: "reduce" });
    try {
      const page = await ctx.newPage();
      await page.goto(`${BASE}/super-admin`);
      const reveal = page.getByRole("button", { name: "Show password" });
      await tabTo(page, reveal);
      await page.keyboard.press("Enter");
      expect(await page.locator("#password").getAttribute("type")).toBe("text");
      await page.keyboard.press("Enter");
      expect(await page.locator("#password").getAttribute("type")).toBe("password");
      await page.goto(`${BASE}/portal/${token}`);
      const withdraw = page.getByRole("button", { name: "Withdraw my application" });
      await withdraw.waitFor();
      await tabTo(page, withdraw);
      await page.keyboard.press("Enter");
      const dialog = page.getByRole("dialog");
      await dialog.waitFor();
      await page.keyboard.press("Escape");
      await dialog.waitFor({ state: "hidden" });
      expect(await withdraw.evaluate((element) => element === document.activeElement)).toBe(true);
    } finally { await ctx.close(); }
  }, 90_000);
});
