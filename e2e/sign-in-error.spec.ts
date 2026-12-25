import { expect, it } from "vitest";
import { BASE, enabled, launch, USERS } from "./helpers";

it.skipIf(!enabled || process.env.E2E_EMPTY === "1")("does not expose a logbook reference for incorrect credentials", async () => {
  const browser = await launch();
  try {
    const noJs = await browser.newContext({ javaScriptEnabled: false });
    try {
      const unhydrated = await noJs.newPage();
      await unhydrated.goto(`${BASE}/employee`, { waitUntil: "domcontentloaded", timeout: 90_000 });
      expect(await unhydrated.getByRole("button", { name: "Sign in", exact: true }).isDisabled()).toBe(true);
      await unhydrated.getByText("Loading sign-in. Enable JavaScript if this does not finish.").waitFor();
      await unhydrated.locator("#email").fill(USERS.engineer);
      await unhydrated.locator("#password").fill("incorrect-fixture-password");
      await unhydrated.locator("#password").press("Enter");
      expect(new URL(unhydrated.url()).pathname).toBe("/employee");
      expect((await unhydrated.request.get(`${BASE}/api/health`, { timeout: 5000 })).ok()).toBe(true);
    } finally { await noJs.close(); }
    const page = await browser.newPage();
    await page.goto(`${BASE}/employee`, { waitUntil: "domcontentloaded", timeout: 90_000 });
    await page.locator("#email").fill(USERS.engineer);
    await page.locator("#password").fill("incorrect-fixture-password");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    const alert = page.getByRole("alert").filter({ hasText: "That email and password do not match." });
    await alert.waitFor();
    expect((await alert.innerText()).trim()).toBe("That email and password do not match.");
    expect((await page.request.get(`${BASE}/api/health`)).ok()).toBe(true);
  } finally {
    await browser.close();
  }
}, 150_000);
