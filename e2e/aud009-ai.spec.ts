import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Browser } from "playwright";
import { createClient } from "../src/server/db";
import { seedHiring } from "../prisma/seed/hiring";
import { BASE, enabled, launch, signedIn, USERS } from "./helpers";

describe.skipIf(!enabled)("mock showcase labels", () => {
  let browser: Browser;
  const db = createClient(process.env.DATABASE_URL ?? "postgresql://unused");
  beforeAll(async () => { await seedHiring(db); browser = await launch(); });
  afterAll(async () => { await browser?.close(); await db.$disconnect(); });
  it("identifies mock AI, the stored fixture, and independently labelled historical compiler results", async () => {
    const session = await signedIn(browser, USERS.owner);
    try {
      await session.page.goto(`${BASE}/agents/studio`);
      await session.page.getByText("Demo mode · No live AI").waitFor();
      const fixture = await db.aiEvaluation.findFirstOrThrow({ where: { model: "fixture:demo" }, select: { applicationId: true } });
      await session.page.goto(`${BASE}/hiring/applications/${fixture.applicationId}`);
      await session.page.getByText("Stored demo example (not model output)").waitFor();
      await session.page.goto(`${BASE}/docs/model-card`);
      await session.page.getByText(/Configured AI provider: mock/).waitFor();
      await session.page.getByText(/ordering can therefore depend on model output/).waitFor();
      const compilerRows = session.page.getByRole("row").filter({ hasText: "Valid spec rate" });
      expect(await compilerRows.filter({ hasText: "mock" }).count()).toBeGreaterThan(0);
      expect(await compilerRows.filter({ hasText: "mock" }).first().innerText()).toMatch(/\d+(?:\.\d+)? %.*mock.*compile-agent-v\d+/);
      expect(await compilerRows.filter({ hasText: "ollama" }).count()).toBeGreaterThanOrEqual(2);
      expect(await session.page.getByRole("row").filter({ hasText: "Support agreement" }).innerText()).toContain("62.8 %");
      await session.page.getByText(/does not demonstrate fairness/).waitFor();
    } finally { await session.ctx.close(); }
  }, 120_000);
});
