// C-12: hiring end to end in a real browser (Plan 9.4, FR-M10-07, -08). Owner: Person C.
// Run: build and start the app on a throwaway database made by `npx tsx e2e/prepare.ts`, then
// E2E_BASE_URL=http://localhost:3000 npx vitest run --config e2e/vitest.config.mts (CI job "e2e" does this).
// Uses the mock AI provider. Skipped when E2E_BASE_URL is not set.
import path from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { chromium, type Browser, type BrowserContext, type Page } from "playwright";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { seedHiring } from "../prisma/seed/hiring";
import { createClient } from "../src/server/db";
import { fillCriteria } from "./helpers";

const BASE = process.env.E2E_BASE_URL ?? "";
const PASSWORD = process.env.E2E_PASSWORD ?? "Correct-horse-12";
const RECRUITER = process.env.E2E_RECRUITER ?? "rukhsana.parvin@brightwave.example";
const MANAGER = process.env.E2E_MANAGER ?? "tanvir.ahmed@brightwave.example";
const RESUME = path.join(__dirname, "..", "prisma", "fixtures", "resumes", "01-nusrat-jahan.pdf");

async function signedIn(browser: Browser, email: string): Promise<{ ctx: BrowserContext; page: Page }> {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  await page.goto(`${BASE}${email === MANAGER ? "/employee" : "/admin"}`);
  await page.fill("#email", email);
  await page.fill("#password", PASSWORD);
  await page.click('button[type="submit"]');
  await page.waitForURL(/\/(dashboard|portal)$/, { timeout: 60_000 });
  return { ctx, page };
}

const row = (page: Page, label: string) => page.locator("li", { hasText: label }).filter({ has: page.getByRole("button", { name: "Open source passage" }) });

describe.skipIf(!BASE)("hiring end to end", () => {
  let browser: Browser;
  let fixtureAppId = "";
  let restore: (() => Promise<void>) | undefined;

  beforeAll(async () => {
    browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM_PATH || undefined });
    // The stored NEEDS_VERIFICATION fixture (FR-M10-13). Idempotent; restored after the test.
    if (process.env.DATABASE_URL) {
      const db = createClient(process.env.DATABASE_URL);
      await seedHiring(db);
      const ev = await db.aiEvaluation.findFirst({ where: { model: "fixture:demo" } });
      if (ev) {
        fixtureAppId = ev.applicationId;
        restore = async () => {
          await db.aiEvaluation.update({ where: { id: ev.id }, data: { criteria: ev.criteria as never } });
          await db.$disconnect();
        };
      }
    }
  }, 120_000);

  afterAll(async () => {
    await restore?.();
    await browser?.close();
  });

  it("recruiter creates a job, adds a consented application, runs the evidence check and verifies a quote", async () => {
    const { ctx, page } = await signedIn(browser, RECRUITER);
    const stamp = Date.now();

    // 1. Job with criteria. The mock supports a criterion when the first three words of its label are in the résumé.
    await page.goto(`${BASE}/hiring/jobs/new`);
    const title = `E2E Support Lead ${stamp}`;
    await page.getByLabel("Job title").fill(title);
    await page.getByLabel("Description").fill("Lead the support team and handle escalated customer issues.");
    const labels = ["Led a support team of 5 or more", "Handled escalated delivery issues end to end", "Wrote and maintained help articles", "Manages a hiring budget"];
    await fillCriteria(page, labels);
    await page.getByRole("button", { name: "Create job" }).click();
    await page.waitForURL(`${BASE}/hiring`, { timeout: 30_000 });
    await page.getByRole("link", { name: title, exact: true }).click();
    await page.waitForURL(/\/hiring\/jobs\/(?!new)[^/]+$/, { timeout: 30_000 });
    await page.getByRole("button", { name: "Publish" }).click();
    await page.getByText("Open", { exact: true }).first().waitFor();

    // 2. Application with the fixture résumé and consent.
    await page.locator("#app-name").fill(`E2E Candidate ${stamp}`);
    await page.locator("#app-email").fill(`e2e-${stamp}@example.com`);
    await page.locator("#app-resume").setInputFiles(RESUME);
    await page.getByLabel("The candidate has read the consent notice and agrees to it.").check();
    await page.getByRole("button", { name: "Add application" }).click();
    await page.waitForURL(/\/hiring\/applications\//, { timeout: 30_000 });

    // 3. Evidence check with the mock.
    await page.getByRole("button", { name: "Run evidence check" }).click();
    await page.getByText("3 of 4 sourced").waitFor({ timeout: 30_000 });
    expect(await page.getByText(/\d+\s?%/).count()).toBe(0);

    // 4. Verify stays disabled until the source passage is opened.
    const r = row(page, labels[0]);
    const verify = r.getByRole("button", { name: "Verify" });
    expect(await verify.isDisabled()).toBe(true);
    await r.getByRole("button", { name: "Open source passage" }).click();
    expect(await page.locator("dialog[open] mark").innerText()).toContain("Led a support team");
    await page.keyboard.press("Escape");
    expect(await verify.isDisabled()).toBe(false);
    await verify.click();
    await r.getByText(/Verified by/).waitFor();
    expect(await page.getByText("3 of 4 sourced").isVisible()).toBe(true);
    await ctx.close();
  }, 180_000);

  it("the seeded candidate shows 4 of 6 sourced with one amber item, and verifying it gives 5 of 6", async () => {
    if (!fixtureAppId) return; // needs DATABASE_URL to seed the fixture
    const { ctx, page } = await signedIn(browser, RECRUITER);
    await page.goto(`${BASE}/hiring/applications/${fixtureAppId}`);
    await page.getByText("4 of 6 sourced").waitFor();
    // Design 12: the candidate page passes axe (WCAG 2.1 AA rules).
    const axe = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(axe.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(" | ")}`)).toEqual([]);
    const amber = row(page, "Communicates in English and Bangla");
    expect(await amber.getByText("Needs verification").isVisible()).toBe(true);
    await amber.getByRole("button", { name: "Open source passage" }).click();
    expect(await page.locator("dialog[open]").getByText("were not found").isVisible()).toBe(true);
    await page.keyboard.press("Escape");
    await amber.getByRole("button", { name: "Verify" }).click();
    await page.getByText("5 of 6 sourced").waitFor();
    await ctx.close();
  }, 120_000);

  it("an employee manager cannot read or change a hiring review", async () => {
    expect(fixtureAppId, "the hiring review fixture must exist").not.toBe("");
    const { ctx, page } = await signedIn(browser, MANAGER);
    try {
      await page.goto(`${BASE}/hiring/applications/${fixtureAppId}`);
      await page.waitForURL("**/portal");
      expect(await page.getByText(/of 6 sourced/).count()).toBe(0);
      expect(await page.getByRole("button", { name: "Verify" }).count()).toBe(0);
      expect(await page.getByRole("button", { name: /evidence check|check again/ }).count()).toBe(0);
      const read = await ctx.request.get(`${BASE}/api/evaluations?applicationId=${fixtureAppId}`);
      expect(read.status()).toBe(403);
      const run = await ctx.request.post(`${BASE}/api/evaluations`, { data: { applicationId: fixtureAppId } });
      expect(run.status()).toBe(403);
    } finally {
      await ctx.close();
    }
  }, 120_000);
});
