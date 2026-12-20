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
      await page.getByLabel("PostgreSQL connection URL").fill("postgresql://wrong@localhost/not-the-configured-database");
      await page.getByLabel("Agent / AI provider").selectOption("http");
      await page.getByLabel("Agent / AI service URL").fill(endpoint);
      await page.getByText("2 models found.", { exact: false }).waitFor();
      await page.getByLabel("Available AI models").selectOption("setup-fixture-model");
      await next.click();
      await page.locator("#ownerName").fill("First Super Admin");
      await page.locator("#ownerEmail").fill(email);
      await page.locator("#password").fill("first-company-test-123");
      await page.locator("#confirmPassword").fill("first-company-test-123");
      await next.click();
      await page.getByRole("button", { name: "Skip for now", exact: true }).click();
      await page.getByText("Could not connect to that PostgreSQL database. Check that it exists and the credentials are correct.", { exact: true }).first().waitFor();
      expect(await db.organisation.count()).toBe(0);
      await page.getByLabel("PostgreSQL connection URL").fill(process.env.E2E_OFFICE_URL!);
      await next.click();
      await next.click();
      await page.getByRole("button", { name: "Skip for now", exact: true }).click();
      await page.waitForURL("**/dashboard");
      expect(await office.user.findUnique({ where: { email }, select: { role: true } })).toEqual({ role: "SUPER_ADMIN" });
      expect(await office.organisation.findFirst({ select: { name: true, aiConnection: true } })).toEqual({ name: company, aiConnection: { aiProvider: "http", aiUrl: endpoint, aiModel: "setup-fixture-model" } });

      for (const [role, home] of [["EMPLOYEE", "/portal"], ["ADMIN", "/dashboard"]]) {
        const companyEmail = `${role.toLowerCase()}@example.test`;
        await page.goto(`${BASE}/employees/new`, { waitUntil: "domcontentloaded" });
        await page.getByLabel("Role", { exact: true }).selectOption(role);
        await page.getByLabel("Full name").fill(`New ${role}`);
        await page.getByLabel("Company email (sign-in)").fill(companyEmail);
        await page.getByRole("textbox", { name: "Onboarding contact email", exact: true }).fill(`${role.toLowerCase()}-contact@example.test`);
        await page.getByLabel("I confirm the company mailbox already exists.").check();
        await page.getByLabel("I verified that the recipient can access the onboarding contact email.").check();
        await page.getByLabel("Job title").fill(`Designation ${role}`);
        await page.getByLabel("Start date").fill("2026-12-14");
        await page.getByRole("button", { name: "Issue account and send activation" }).click();
        const link = page.getByLabel("Invite link", { exact: true });
        await link.waitFor();
        expect(await office.user.findUnique({ where: { email: companyEmail }, select: { active: true, onboardingPending: true } })).toEqual({ active: false, onboardingPending: true });
        const recipient = await browser.newPage();
        try {
          const activation = await link.inputValue();
          await recipient.goto(activation, { waitUntil: "domcontentloaded" });
          await recipient.getByLabel("New password").fill("test-recipient-pass-123");
          await recipient.getByLabel("Confirm password").fill("test-recipient-pass-123");
          await recipient.getByRole("button", { name: "Save password" }).click();
          await recipient.waitForURL(new RegExp(`${role === "ADMIN" ? "/admin" : "/employee"}\\?reset=done`));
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
