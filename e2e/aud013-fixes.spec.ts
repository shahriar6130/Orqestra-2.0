import AxeBuilder from "@axe-core/playwright";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Browser } from "playwright";
import { BASE, enabled, launch, signedIn, USERS } from "./helpers";

describe.skipIf(!enabled)("AUD-013 accessibility fixes", () => {
  let browser: Browser;
  beforeAll(async () => { browser = await launch(); });
  afterAll(async () => { await browser?.close(); });

  it("includes the visible account text in its accessible name and passes the label rule", async () => {
    const { ctx, page } = await signedIn(browser, USERS.owner);
    try {
      await page.goto(`${BASE}/dashboard`);
      const account = page.locator("#workspace-sidebar").getByRole("button", { name: /Account menu/ });
      expect(await account.getAttribute("aria-label")).toContain("Amina Rahman Managing Director");
      const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      expect(axe.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => ({ id: v.id, nodes: v.nodes.map((n) => ({ html: n.html, summary: n.failureSummary })) }))).toEqual([]);
      await account.focus(); await page.keyboard.press("Enter");
      expect(await account.getAttribute("aria-expanded")).toBe("true");
      await page.keyboard.press("Escape");
      expect(await account.getAttribute("aria-expanded")).toBe("false");
      expect(await account.evaluate((e) => document.activeElement === e)).toBe(true);
      await page.getByRole("button", { name: "Collapse sidebar" }).click();
      expect(await page.locator("#workspace-sidebar").getByRole("button", { name: "Account menu", exact: true }).count()).toBe(1);
    } finally { await ctx.close(); }
  });

  it("makes mobile table regions reachable and scrollable with the keyboard", async () => {
    const { ctx, page } = await signedIn(browser, USERS.owner);
    try {
      await page.setViewportSize({ width: 390, height: 844 });
      for (const [route, name] of [["/employees", "Employees table"], ["/attendance", "Attendance table"], ["/hiring", "Jobs table"], ["/reports", "Attendance report table"]]) {
        await page.goto(`${BASE}${route}`);
        const region = page.getByRole("region", { name, exact: true });
        await region.waitFor();
        expect(await page.getByText("Scroll sideways to see more columns.").isVisible()).toBe(true);
        const widths = await region.evaluate((e) => ({ client: e.clientWidth, scroll: e.scrollWidth }));
        expect(widths.scroll, route).toBeGreaterThan(widths.client);
        let focused = false;
        for (let i = 0; i < 100; i++) {
          await page.keyboard.press("Tab");
          if (await region.evaluate((e) => document.activeElement === e)) { focused = true; break; }
        }
        expect(focused, route).toBe(true);
        const before = await region.evaluate((e) => e.scrollLeft);
        await page.keyboard.press("ArrowRight");
        await page.waitForTimeout(200);
        expect(await region.evaluate((e) => e.scrollLeft), route).toBeGreaterThan(before);
      }
    } finally { await ctx.close(); }
  }, 120_000);
});
