import { it, expect } from "vitest";
import { enabled, launch, signedIn, USERS } from "./helpers";

// Workspace refresh: one selected colour for every role, one label weight for every item, and an inset rounded pill.
it.skipIf(!enabled)("keeps sidebar labels one weight and signals selection with a blue icon on an inset pill", async () => {
  const browser = await launch();
  try {
    for (const email of [USERS.admin, USERS.owner, USERS.engineer]) {
      const selectedColor = "rgb(33, 78, 134)";
      const { ctx, page } = await signedIn(browser, email);
      try {
        const rail = page.locator("#workspace-sidebar");
        const active = rail.locator('[aria-current="page"]');
        await active.waitFor();
        // Selection is never signalled by weight: every navigation label shares one weight.
        expect(new Set(await rail.locator('nav[aria-label="Main"] li > a').evaluateAll((nodes) => nodes.map((node) => getComputedStyle(node).fontWeight)))).toEqual(new Set(["500"]));
        const inspect = async () => {
          await expect.poll(() => active.locator("svg").evaluate((node) => getComputedStyle(node).color)).toBe(selectedColor);
          expect(await active.evaluate((node) => getComputedStyle(node).borderRadius)).toBe("10px");
          await expect.poll(async () => {
            const box = (await rail.boundingBox())!;
            const item = (await active.boundingBox())!;
            return item.x > box.x && item.x + item.width < box.x + box.width;
          }).toBe(true);
        };
        await inspect();
        const other = rail.locator('a:not([aria-current="page"])').first();
        await other.hover();
        await inspect();
        const target = await other.getAttribute("href");
        await other.click();
        await expect.poll(() => active.getAttribute("href"), { timeout: 30_000 }).toBe(target);
        await inspect();
        if (email === USERS.admin) {
          if (process.env.ORQ_SIDEBAR_SHOTS) await page.screenshot({ path: `${process.env.ORQ_SIDEBAR_SHOTS}/orq-sidebar-regular.png`, animations: "disabled" });
          await rail.getByRole("button", { name: "Collapse sidebar" }).click();
          await rail.getByRole("button", { name: "Expand sidebar" }).waitFor();
          await inspect();
          await page.setViewportSize({ width: 390, height: 844 });
          await page.getByRole("button", { name: "Open menu" }).click();
          const drawer = page.getByRole("dialog");
          expect(await drawer.locator('[aria-current="page"]').evaluate((node) => getComputedStyle(node).fontWeight)).toBe("500");
          expect(await drawer.locator('[aria-current="page"] svg').evaluate((node) => getComputedStyle(node).color)).toBe(selectedColor);
          if (process.env.ORQ_SIDEBAR_SHOTS) await page.screenshot({ path: `${process.env.ORQ_SIDEBAR_SHOTS}/orq-sidebar-regular-mobile.png`, animations: "disabled" });
        }
      } finally { await ctx.close(); }
    }
  } finally { await browser.close(); }
}, 180000);
