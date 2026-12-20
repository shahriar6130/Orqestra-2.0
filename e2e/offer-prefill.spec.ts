import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Browser } from "playwright";
import { createClient } from "../src/server/db";
import { BASE, enabled, launch, signedIn, USERS } from "./helpers";

describe.skipIf(!enabled)("accepted offer handoff", () => {
  let browser: Browser;
  const db = createClient(process.env.DATABASE_URL ?? "postgresql://unused");
  beforeAll(async () => { browser = await launch(); });
  afterAll(async () => { await browser?.close(); await db.$disconnect(); });

  it("lets HR record acceptance and a Super Admin use the prefilled onboarding form", async () => {
    const suffix = crypto.randomUUID();
    const email = `offer-${suffix}@example.invalid`;
    const job = await db.job.create({ data: { title: `Support Lead ${suffix}`, description: "Offer fixture", criteria: [], status: "OPEN" } });
    const candidate = await db.candidate.create({ data: { name: "Offer Candidate", email } });
    const application = await db.application.create({ data: { jobId: job.id, candidateId: candidate.id, stage: "OFFER" } });
    await db.offer.create({ data: { applicationId: application.id, state: "SENT", currency: "BDT", amount: 85000 } });
    const hr = await signedIn(browser, USERS.admin);
    const owner = await signedIn(browser, USERS.owner);
    try {
      await hr.page.goto(`${BASE}/hiring/applications/${application.id}`);
      await hr.page.getByRole("button", { name: "Mark as accepted" }).click();
      const handoff = hr.page.getByRole("link", { name: "Prefilled employee form" });
      await handoff.waitFor();
      expect(await hr.page.getByText(/A Super Admin must issue/).isVisible()).toBe(true);
      expect((await db.application.findUniqueOrThrow({ where: { id: application.id } })).stage).toBe("HIRED");
      await hr.page.reload();
      await handoff.waitFor();
      const href = await handoff.getAttribute("href");
      expect(href).toMatch(/^\/employees\/new\?prefill=/);
      await owner.page.goto(`${BASE}${href}`);
      expect(await owner.page.getByLabel("Full name").inputValue()).toBe(candidate.name);
      expect(await owner.page.getByLabel("Onboarding contact email", { exact: true }).inputValue()).toBe(email);
      expect(await owner.page.getByLabel("Job title").inputValue()).toBe(job.title);
      expect(await owner.page.getByLabel("Company email (sign-in)").inputValue()).not.toBe(email);
    } finally { await hr.ctx.close(); await owner.ctx.close(); }
  }, 90_000);
});
