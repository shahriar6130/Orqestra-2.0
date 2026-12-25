import type { Browser } from "playwright";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient } from "../src/server/db";
import { BASE, enabled, launch } from "./helpers";

describe.skipIf(!enabled || process.env.E2E_EMPTY !== "1")("first company browser setup", () => {
  let browser: Browser;
  beforeAll(async () => { browser = await launch(); });
  afterAll(async () => { await browser?.close(); });

  it("rejects the wrong DB connection and creates the founding Super Admin with AI settings", async () => {
    const page = await browser.newPage();
    const db = createClient(process.env.DATABASE_URL!);
    const endpoint = process.env.E2E_MODEL_URL!;
    const office = createClient(process.env.E2E_OFFICE_URL!);
    const company = "First company browser fixture";
    const email = "founder@example.test";
    try {
      await page.goto(`${BASE}/setup`, { waitUntil: "domcontentloaded" });
      const next = page.getByRole("button", { name: "Continue", exact: true });
      await page.getByRole("button", { name: "Get started", exact: true }).click();
      await page.getByRole("textbox", { name: "Company name" }).fill(company);
      for (let i = 0; i < 4; i++) await next.click();
      const missingDatabase = new URL(process.env.E2E_OFFICE_URL!);
      missingDatabase.pathname = "/orqestra_missing_first_company_fixture";
      await page.getByLabel("Database URL", { exact: true }).fill(missingDatabase.toString());
      await page.getByRole("radio", { name: /My own AI service/ }).check();
      await page.getByLabel("Service address", { exact: true }).fill(endpoint);
      await page.getByRole("button", { name: "Find models", exact: true }).click();
      await page.getByRole("group", { name: "Models this service offers" }).getByRole("button", { name: "setup-fixture-model", exact: true }).click();
      await next.click();
      await page.locator("#ownerName").fill("First Super Admin");
      await page.locator("#ownerEmail").fill(email);
      await page.locator("#password").fill("first-company-test-123");
      await page.locator("#confirmPassword").fill("first-company-test-123");
      await next.click();
      await page.getByRole("button", { name: "Skip for now", exact: true }).click();
      await page.getByText('The database "orqestra_missing_first_company_fixture" does not exist on that server.', { exact: false }).first().waitFor();
      expect(await db.organisation.count()).toBe(0);
      await page.getByLabel("Database URL", { exact: true }).fill(process.env.E2E_OFFICE_URL!);
      await next.click();
      await next.click();
      await page.getByRole("button", { name: "Skip for now", exact: true }).click();
      await page.waitForURL("**/dashboard");
      expect(await office.user.findUnique({ where: { email }, select: { role: true } })).toEqual({ role: "SUPER_ADMIN" });
      expect(await office.organisation.findFirst({ select: { name: true, aiConnection: true } })).toEqual({ name: company, aiConnection: { aiProvider: "http", aiUrl: endpoint, aiModel: "setup-fixture-model" } });

      const noJs = await browser.newContext({ javaScriptEnabled: false });
      try {
        await noJs.addCookies(await page.context().cookies());
        const unhydrated = await noJs.newPage();
        await unhydrated.goto(`${BASE}/employees/new`, { waitUntil: "domcontentloaded" });
        expect(await unhydrated.getByLabel("Full name").isDisabled()).toBe(true);
      } finally { await noJs.close(); }

      for (const [role, home] of [["EMPLOYEE", "/portal"], ["ADMIN", "/dashboard"]]) {
        const companyEmail = `${role.toLowerCase()}@example.test`;
        await page.goto(`${BASE}/employees/new`, { waitUntil: "domcontentloaded" });
        await expect.poll(() => page.getByLabel("Full name").isEnabled()).toBe(true);
        await page.getByLabel("Full name").fill(`New ${role}`);
        // Wait for the controlled name input's React update before choosing the role.
        await expect.poll(() => page.getByLabel("Company email (sign-in)").inputValue()).toContain(role === "ADMIN" ? "new.admin" : "new.employee");
        await page.getByLabel("Role", { exact: true }).selectOption(role);
        await page.getByLabel("Company email (sign-in)").fill(companyEmail);
        await page.getByRole("textbox", { name: "Onboarding contact email", exact: true }).fill(`${role.toLowerCase()}-contact@example.test`);
        await page.getByLabel("I confirm the company mailbox already exists.").check();
        await page.getByLabel("I verified that the recipient can access the onboarding contact email.").check();
        await page.getByLabel("Job title").fill(`Designation ${role}`);
        await page.getByLabel("Start date").fill("2026-12-14");
        await page.getByRole("button", { name: "Issue account and send activation" }).click();
        const link = page.getByLabel("Invite link", { exact: true });
        await link.waitFor();
        expect(await office.user.findUnique({ where: { email: companyEmail }, select: { role: true, active: true, onboardingPending: true } })).toEqual({ role, active: false, onboardingPending: true });
        const recipient = await browser.newPage();
        try {
          const activation = await link.inputValue();
          await recipient.goto(activation, { waitUntil: "domcontentloaded" });
          await recipient.getByLabel("New password").fill("test-recipient-pass-123");
          await recipient.getByLabel("Confirm password").fill("test-recipient-pass-123");
          await recipient.getByRole("button", { name: "Save password" }).click();
          await expect.poll(() => recipient.url(), { timeout: 30_000 }).toBe(`${BASE}${role === "ADMIN" ? "/admin" : "/employee"}?reset=done`);
          await recipient.locator("#email").fill(companyEmail);
          await recipient.locator('input[autocomplete="current-password"]').fill("test-recipient-pass-123");
          await recipient.getByRole("button", { name: "Sign in", exact: true }).click();
          await recipient.waitForURL(`${BASE}${home}`);
          await recipient.goto(activation, { waitUntil: "domcontentloaded" });
          await recipient.getByText("This link has already been used.").waitFor();
        } finally { await recipient.close(); }
      }
    } finally {
      await page.close();
      expect(await db.organisation.count()).toBe(0);
      await office.$disconnect();
      await db.$disconnect();
    }
  });
});
