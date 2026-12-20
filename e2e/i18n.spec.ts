// A-12: the language switch works end to end in a browser: the page strings, the lang attribute, the saved choice.
import type { Browser } from "playwright";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { BASE, enabled, launch, signedIn, text, USERS } from "./helpers";

describe.skipIf(!enabled)("language switch (FR-M20-01)", () => {
  let browser: Browser;
  beforeAll(async () => { browser = await launch(); });
  afterAll(async () => { await browser?.close(); });

  it("switches the leave page to Bangla and back, and remembers the choice", async () => {
    const { ctx, page } = await signedIn(browser, USERS.engineer2);
    expect(await text(page, "/portal/leave")).toContain("My requests");

    await page.getByRole("button", { name: "Account menu" }).click();
    await page.getByRole("link", { name: "Preferences" }).click();
    await page.waitForURL(`${BASE}/preferences`);
    const main = page.getByRole("main");
    await main.getByRole("button", { name: "বাংলা" }).click();
    await main.getByRole("heading", { name: "পছন্দসমূহ", exact: true }).waitFor({ timeout: 30_000 });

    // The choice persists across routes and full page loads.
    await page.goto(`${BASE}/portal/leave`);
    await main.getByRole("heading", { name: "আমার আবেদন", exact: true }).waitFor();
    expect(await page.locator("div[lang]").first().getAttribute("lang")).toBe("bn");
    expect(await main.innerText()).not.toContain("My requests");

    await page.getByRole("button", { name: "অ্যাকাউন্ট মেনু" }).click();
    await page.getByRole("link", { name: "পছন্দসমূহ" }).click();
    await page.waitForURL(`${BASE}/preferences`);
    await main.getByRole("button", { name: "English" }).click();
    await main.getByRole("heading", { name: "Preferences", exact: true }).waitFor({ timeout: 30_000 });
    await page.goto(`${BASE}/portal/leave`);
    await main.getByRole("heading", { name: "My requests", exact: true }).waitFor();
    await ctx.close();
  });
});
