import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Browser } from "playwright";
import { BASE, enabled, launch, signedIn, USERS } from "./helpers";

describe.skipIf(!enabled || process.env.AUD009_OUTAGE !== "1")("AI provider outage", () => {
  let browser: Browser;
  beforeAll(async () => { browser = await launch(); });
  afterAll(async () => { await browser?.close(); });
  it("uses the built-in fallback and allows a manual rule when the provider is unavailable", async () => {
    const session = await signedIn(browser, USERS.owner);
    try {
      await session.page.goto(`${BASE}/agents/studio`);
      expect(await session.page.getByText(/Mock AI is active/).count()).toBe(0);
      await session.page.getByLabel("What should the agent look for?").fill("Tell me about open handover tasks that need attention.");
      await session.page.getByRole("button", { name: "Compile", exact: true }).click();
      await session.page.getByText("The AI model could not read this request, so the built-in rules interpreter built it. Check the rule before saving.").waitFor();
      await session.page.getByRole("button", { name: "Run dry run" }).waitFor();
      await session.page.getByLabel("What should the agent look for?").fill("Write a poem about the office.");
      await session.page.getByRole("button", { name: "Compile", exact: true }).click();
      await session.page.getByRole("alert").getByText("AI is unavailable. You can continue manually.").waitFor();
      await session.page.getByRole("button", { name: "Use handover rule" }).click();
      await session.page.getByRole("button", { name: "Run dry run" }).waitFor();
    } finally { await session.ctx.close(); }
  }, 120_000);
});
