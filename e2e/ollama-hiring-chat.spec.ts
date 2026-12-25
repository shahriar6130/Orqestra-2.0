// Opt-in real-model check; run only against the disposable database created by scripts/e2e.ts.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Browser } from "playwright";
import { seedHiring } from "../prisma/seed/hiring";
import { createClient } from "../src/server/db";
import { BASE, enabled, launch, signedIn, USERS } from "./helpers";

describe.skipIf(!enabled || process.env.OLLAMA_HIRING_CHAT_CHECK !== "1")("real-model hiring and assistant", () => {
  const db = createClient(process.env.DATABASE_URL ?? "postgresql://unused");
  let browser: Browser;
  beforeAll(async () => { await seedHiring(db); browser = await launch(); }, 120_000);
  afterAll(async () => { await browser?.close(); await db.$disconnect(); });

  it("runs a hiring evidence check through the configured model", async () => {
    const fixture = await db.aiEvaluation.findFirstOrThrow({ where: { model: "fixture:demo" }, select: { applicationId: true } });
    const before = await db.aiEvaluation.count({ where: { applicationId: fixture.applicationId } });
    const session = await signedIn(browser, USERS.owner);
    try {
      await session.page.goto(`${BASE}/hiring/applications/${fixture.applicationId}`);
      await session.page.getByRole("button", { name: "Run the check again" }).click();
      await expect.poll(() => db.aiCallLog.count({ where: { task: "evaluate" } }), { timeout: 300_000, interval: 1000 }).toBeGreaterThan(0);
      const call = await db.aiCallLog.findFirstOrThrow({ where: { task: "evaluate" }, orderBy: { createdAt: "desc" } });
      expect(call.model).toBe("qwen3.5:9b");
      expect(call.schemaOk, call.error ?? "").toBe(true);
      await expect.poll(() => db.aiEvaluation.count({ where: { applicationId: fixture.applicationId } }), { timeout: 15_000 }).toBeGreaterThan(before);
      console.log(`Hiring evidence: model=${call.model}, schemaOk=${call.schemaOk}, latencyMs=${call.latencyMs}`);
    } finally { await session.ctx.close(); }
  }, 360_000);

  it("answers a company question in Orqi using the configured model", async () => {
    const session = await signedIn(browser, USERS.owner);
    try {
      await session.page.goto(`${BASE}/assistant`);
      const started = Date.now();
      await session.page.getByRole("button", { name: "Give me a company overview" }).click();
      const live = session.page.locator('[aria-live="polite"]');
      await expect.poll(() => live.locator("p.whitespace-pre-wrap").count(), { timeout: 300_000, interval: 1000 }).toBe(2);
      const text = await live.innerText();
      console.log(`Orqi response: ${text.slice(0, 800)}`);
      expect(text).toContain("Give me a company overview");
      expect(text).not.toMatch(/unavailable right now|Something went wrong|could not work that out/);
      expect(text).toContain("Looked at: the company overview");
      const call = await db.aiCallLog.findFirstOrThrow({ where: { task: "assistant" }, orderBy: { createdAt: "desc" } });
      expect(call.model).toBe("qwen3.5:9b");
      expect(call.schemaOk, call.error ?? "").toBe(true);
      console.log(`Orqi: model=${call.model}, schemaOk=${call.schemaOk}, lastCallMs=${call.latencyMs}, totalMs=${Date.now() - started}; response=${text.slice(0, 800)}`);
    } finally { await session.ctx.close(); }
  }, 420_000);
});
