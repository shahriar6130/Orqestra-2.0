import { expect, it } from "vitest";
import { BASE, enabled, launch, PASSWORD, signedIn, USERS } from "./helpers";

it.skipIf(!enabled || process.env.E2E_EMPTY === "1")("separates account logout from choosing an existing company", async () => {
  const raw = process.env.DATABASE_URL ?? "";
  const url = new URL(raw);
  if (!["localhost", "127.0.0.1"].includes(url.hostname) || !url.pathname.startsWith("/orqestra_e2e_")) {
    throw new Error("This test requires the disposable local E2E database.");
  }
  const browser = await launch();
  const { ctx, page } = await signedIn(browser, USERS.owner);
  try {
    await page.goto(`${BASE}/`);
    await page.getByRole("button", { name: "Log out", exact: true }).click();
    await page.getByRole("button", { name: "Log out", exact: true }).waitFor({ state: "hidden" });
    await page.getByRole("heading", { name: "Welcome back" }).waitFor();
    expect(await page.getByRole("button", { name: "Log out", exact: true }).count()).toBe(0);
    await page.goto(`${BASE}/dashboard`);
    expect(new URL(page.url()).pathname).toBe("/");
    await page.getByRole("button", { name: "Switch company" }).click();
    await page.getByRole("heading", { name: "Switch company" }).waitFor();
    expect(new URL(page.url()).pathname).toBe("/switch-company");
    await page.getByLabel("Database URL (local or online)").fill("not-a-database-url");
    await page.getByRole("button", { name: "Connect", exact: true }).click();
    await page.getByRole("alert").filter({ hasText: "Enter the PostgreSQL connection URL" }).waitFor();
    await page.getByLabel("Database URL (local or online)").fill(raw);
    await page.getByRole("button", { name: "Connect", exact: true }).click();
    await page.waitForURL(`${BASE}/`, { timeout: 90_000 });
    await page.getByRole("heading", { name: "Welcome back" }).waitFor();
    await page.locator("#email").fill(USERS.owner);
    await page.locator("#password").fill(PASSWORD);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await page.waitForURL(`${BASE}/dashboard`);
    await page.goto(`${BASE}/`);
    await page.getByRole("button", { name: "Switch company" }).click();
    await page.waitForURL(`${BASE}/switch-company`);
    await page.getByRole("link", { name: "Back to sign in" }).click();
    await page.goto(`${BASE}/dashboard`);
    expect(new URL(page.url()).pathname).toBe("/");
  } finally { await ctx.close(); await browser.close(); }
}, 120_000);
