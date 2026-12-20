import { describe, it, expect } from "vitest";
import { BASE, enabled, launch, signedIn, USERS } from "./helpers";

describe.skipIf(!enabled)("site typography", () => {
  // The workspace refresh uses Outfit for every interface role (public/fonts/README.md).
  it("uses Outfit for controls, headings and navigation", async () => {
    const browser = await launch();
    try {
      const { ctx, page } = await signedIn(browser, USERS.owner);
      try {
        await page.goto(`${BASE}/dashboard`, { waitUntil: "domcontentloaded", timeout: 90000 });
        await page.evaluate(() => document.fonts.ready);
        for (const selector of ["h1", "#workspace-sidebar a", "button"]) {
          const el = page.locator(selector).filter({ visible: true }).first();
          await el.waitFor();
          expect(await el.evaluate((node) => getComputedStyle(node).fontFamily)).toContain("Outfit Variable");
        }
        expect(await page.evaluate(() => document.fonts.check('16px "Outfit Variable"'))).toBe(true);
      } finally { await ctx.close(); }
    } finally { await browser.close(); }
  }, 180000);
});
