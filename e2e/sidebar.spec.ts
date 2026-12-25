import { join } from "node:path";
import type { Browser } from "playwright";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { BASE, enabled, launch, signedIn, USERS } from "./helpers";

describe.skipIf(!enabled)("workspace sidebar", () => {
  let browser: Browser;
  beforeAll(async () => { browser = await launch(); });
  afterAll(async () => { await browser?.close(); });

  it("pins the account footer, collapses with a chevron, and logs out from the mobile drawer", async () => {
    const { ctx, page } = await signedIn(browser, USERS.owner);
    const capture = async (name: string) => {
      const dir = process.env.ORQ_SIDEBAR_SHOTS;
      if (dir) await page.screenshot({ path: join(dir, `orq-sidebar-${name}.png`), animations: "disabled", style: "nextjs-portal { visibility: hidden; }" });
    };
    try {
      await page.goto(`${BASE}/settings/database`, { waitUntil: "domcontentloaded" });
      const sidebar = page.locator("#workspace-sidebar");
      const active = sidebar.locator('[aria-current="page"]');
      // Next may briefly retain the previous page while the new one streams in.
      await expect.poll(() => active.count()).toBe(1);
      await active.waitFor();
      expect(await active.innerText()).toBe("Settings");
      const footer = sidebar.locator("[data-sidebar-account]");
      const account = footer.getByRole("button", { name: "Account menu" });
      for (const [label, weight] of [["Amina Rahman", "400"], ["Managing Director", "700"]]) {
        const text = account.getByText(label, { exact: true });
        await text.waitFor();
        expect(await text.evaluate((node) => getComputedStyle(node).fontWeight)).toBe(weight);
      }
      const brand = (await sidebar.locator("[data-sidebar-brand]").boundingBox())!;
      expect(brand.y).toBeGreaterThanOrEqual(38);
      // The selected item spans the full width of the rail.
      const rail = (await sidebar.boundingBox())!;
      const item = (await active.boundingBox())!;
      expect(Math.abs(item.x - rail.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(item.x + item.width - rail.x - rail.width)).toBeLessThanOrEqual(1);
      expect(await page.getByRole("button", { name: "Log out", exact: true }).count()).toBe(1);
      expect(await footer.evaluate((node) => Math.abs(node.getBoundingClientRect().bottom - innerHeight))).toBeLessThanOrEqual(1);
      expect(await sidebar.getByRole("button", { name: "Collapse sidebar" }).innerText()).toBe("");
      await sidebar.getByRole("link", { name: "Logbook" }).hover();
      await capture("desktop");
      await sidebar.getByRole("button", { name: "Collapse sidebar" }).click();
      await sidebar.getByRole("button", { name: "Expand sidebar" }).waitFor();
      await page.reload({ waitUntil: "domcontentloaded" });
      await sidebar.getByRole("button", { name: "Expand sidebar" }).waitFor();
      expect(await sidebar.getAttribute("data-collapsed")).toBe("true");
      await capture("collapsed");
      await page.setViewportSize({ width: 390, height: 844 });
      const menu = page.getByRole("button", { name: "Open menu" });
      await menu.click();
      const drawer = page.getByRole("dialog");
      await drawer.getByRole("link", { name: "Settings", exact: true }).waitFor();
      const mobileAccount = drawer.getByRole("button", { name: "Account menu" });
      await mobileAccount.getByText("Managing Director", { exact: true }).waitFor();
      await capture("mobile");
      await mobileAccount.click();
      const details = drawer.locator("[data-account-details]");
      await details.waitFor({ timeout: 6_000 });
      expect(await drawer.getByRole("button", { name: /^(English|বাংলা)$/ }).count()).toBe(0);
      await capture("mobile-account");
      await page.keyboard.press("Escape");
      await details.waitFor({ state: "hidden" });
      expect(await drawer.isVisible()).toBe(true);
      await page.keyboard.press("Escape");
      await drawer.waitFor({ state: "hidden" });
      expect(await menu.evaluate((button) => document.activeElement === button)).toBe(true);
      await menu.click();
      await drawer.getByRole("button", { name: "Log out", exact: true }).click();
      await page.waitForURL(`${BASE}/`);
      await page.getByRole("heading", { name: "Welcome back" }).waitFor();
      expect(await drawer.isVisible()).toBe(false);
      await page.goto(`${BASE}/dashboard`);
      await page.waitForURL(`${BASE}/`);
      await page.getByRole("heading", { name: "Welcome back" }).waitFor();
    } finally { await ctx.close(); }
  });

  it("keeps employee navigation personal", async () => {
    const { ctx, page } = await signedIn(browser, USERS.engineer);
    try {
      const sidebar = page.locator("#workspace-sidebar");
      await sidebar.getByRole("link", { name: "My tasks" }).waitFor();
      expect(await sidebar.getByRole("link", { name: "Database" }).count()).toBe(0);
      const account = sidebar.getByRole("button", { name: "Account menu" });
      await account.getByText("Software Engineer", { exact: true }).waitFor();
      await account.click();
      await sidebar.locator("[data-account-details]").waitFor({ timeout: 6_000 });
      expect(await sidebar.getByRole("group", { name: "Language" }).count()).toBe(0);
      const dir = process.env.ORQ_SIDEBAR_SHOTS;
      if (dir) await sidebar.locator("[data-account-details]").screenshot({ path: join(dir, "employee-account.png"), style: "nextjs-portal { visibility: hidden; }" });
      await sidebar.getByRole("button", { name: "Log out", exact: true }).click();
      await page.waitForURL(`${BASE}/`);
    } finally { await ctx.close(); }
  });
});
