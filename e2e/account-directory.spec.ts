import type { Browser } from "playwright";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { BASE, enabled, launch, signedIn, USERS } from "./helpers";

describe.skipIf(!enabled)("sign-in and credential directory", () => {
  let browser: Browser;
  beforeAll(async () => { browser = await launch(); });
  afterAll(async () => { await browser?.close(); });

  it.each([[USERS.owner, "/super-admin", "/dashboard"], [USERS.admin, "/admin", "/dashboard"], [USERS.engineer, "/employee", "/portal"]])("%s reaches its workspace and can log out on its entrance", async (email, entrance, home) => {
    const { ctx, page } = await signedIn(browser, email);
    try {
      expect(new URL(page.url()).pathname).toBe(home);
      await page.goto(`${BASE}${entrance}`, { waitUntil: "domcontentloaded" });
      await page.getByText(email, { exact: true }).waitFor();
      await page.getByRole("button", { name: "Log out", exact: true }).click();
      await page.waitForURL(`${BASE}/`);
      await page.getByRole("heading", { name: "Welcome back" }).waitFor();
      await page.goto(`${BASE}${home}`, { waitUntil: "domcontentloaded" });
      expect(new URL(page.url()).pathname).toBe("/");
    } finally { await ctx.close(); }
  });

  it("lets only Super Admin search company emails and see password status", async () => {
    const owner = await signedIn(browser, USERS.owner);
    try {
      await owner.page.goto(`${BASE}/logbook`, { waitUntil: "domcontentloaded" });
      await owner.page.getByRole("link", { name: "Account directory" }).click();
      await owner.page.getByRole("textbox", { name: "Search accounts" }).fill(USERS.engineer);
      await owner.page.getByRole("button", { name: "Search" }).click();
      const row = owner.page.getByRole("row").filter({ hasText: USERS.engineer });
      await row.getByText("Password set", { exact: true }).waitFor();
      expect(await owner.page.getByRole("row").count()).toBe(2);
      expect(await owner.page.locator("body").innerText()).not.toContain("Correct-horse-12");
    } finally { await owner.ctx.close(); }
    for (const email of [USERS.admin, USERS.engineer]) {
      const account = await signedIn(browser, email);
      try {
        await account.page.goto(`${BASE}/logbook/accounts`, { waitUntil: "domcontentloaded" });
        await account.page.getByRole("heading", { name: "No access" }).waitFor();
      } finally { await account.ctx.close(); }
    }
  });
});
