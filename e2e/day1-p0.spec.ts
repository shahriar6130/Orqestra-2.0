import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Browser } from "playwright";
import { Prisma } from "@prisma/client";
import { createClient } from "../src/server/db";
import { BASE, enabled, launch, signedIn, text, USERS } from "./helpers";

describe.skipIf(!enabled)("Day 1 priority journeys", () => {
  let browser: Browser;
  const db = createClient(process.env.DATABASE_URL ?? "postgresql://unused");
  beforeAll(async () => {
    const url = new URL(process.env.DATABASE_URL!);
    if (!["127.0.0.1", "localhost"].includes(url.hostname) || !url.pathname.startsWith("/orqestra_e2e_")) throw new Error("Requires the disposable E2E database");
    browser = await launch();
  });
  afterAll(async () => { await browser?.close(); await db.$disconnect(); });

  it("saves the work policy and refuses an employee access", async () => {
    const owner = await signedIn(browser, USERS.owner);
    const employee = await signedIn(browser, USERS.engineer);
    try {
      await owner.page.goto(`${BASE}/settings`);
      const field = owner.page.getByLabel("Grace period (minutes)");
      const old = Number(await field.inputValue());
      const value = old === 11 ? 12 : 11;
      await field.fill(String(value));
      await owner.page.getByRole("button", { name: "Save policy" }).click();
      await owner.page.getByText("Saved", { exact: true }).waitFor();
      await owner.page.reload();
      expect(await field.inputValue()).toBe(String(value));
      expect(await text(employee.page, "/settings")).toContain("No access");
    } finally { await owner.ctx.close(); await employee.ctx.close(); }
  });

  it("filters employees by name and department", async () => {
    const person = await db.employee.findFirstOrThrow({ where: { user: { email: USERS.engineer }, departmentId: { not: null } }, include: { user: true } });
    const admin = await signedIn(browser, USERS.admin);
    try {
      await admin.page.goto(`${BASE}/employees`);
      await admin.page.getByLabel("Search employees").fill(person.user.name);
      await admin.page.getByLabel("Department", { exact: true }).selectOption(person.departmentId!);
      await admin.page.getByRole("button", { name: "Filter", exact: true }).click();
      await admin.page.getByRole("link", { name: person.user.name, exact: true }).waitFor();
      expect(await admin.page.locator("tbody tr").count()).toBe(1);
      await admin.page.getByLabel("Search employees").fill("no-such-employee-day1");
      await admin.page.getByRole("button", { name: "Filter", exact: true }).click();
      await admin.page.getByText("No one matches that search.").waitFor();
    } finally { await admin.ctx.close(); }
  });

  it("shows an employee their own exit case and hides another person's case", async () => {
    const people = await db.employee.findMany({ where: { user: { email: { in: [USERS.engineer, USERS.engineer2] } } }, include: { user: true } });
    const mine = people.find((p) => p.user.email === USERS.engineer)!;
    const other = people.find((p) => p.user.email === USERS.engineer2)!;
    const ownCase = await db.exitCase.create({ data: { employeeId: mine.id, lastWorkingDay: new Date("2027-03-01T00:00:00Z"), reasonCode: "resignation" } });
    const otherCase = await db.exitCase.create({ data: { employeeId: other.id, lastWorkingDay: new Date("2027-03-01T00:00:00Z"), reasonCode: "resignation" } });
    const employee = await signedIn(browser, USERS.engineer);
    try {
      expect(await text(employee.page, `/exit/${ownCase.id}`)).toContain(mine.user.name);
      const denied = await text(employee.page, `/exit/${otherCase.id}`);
      expect(denied).toContain("Page not found");
      expect(denied).not.toContain(other.user.name);
    } finally { await employee.ctx.close(); }
  });

  it("shows interviewer workload to both HR and the Super Admin", async () => {
    const application = await db.application.findFirstOrThrow({ where: { stage: "SCREEN" } });
    const person = await db.user.findUniqueOrThrow({ where: { email: USERS.engineer } });
    for (const email of [USERS.admin, USERS.owner]) {
      const session = await signedIn(browser, email);
      try {
        await session.page.goto(`${BASE}/hiring/applications/${application.id}`);
        const form = session.page.locator("form").filter({ has: session.page.getByRole("button", { name: "Schedule interview" }) });
        await form.getByRole("checkbox", { name: new RegExp(`${person.name}.*in 14 days`) }).waitFor();
      } finally { await session.ctx.close(); }
    }
  });

  it("previews a candidate CSV, downloads errors, and applies the valid row", async () => {
    const job = await db.job.create({ data: { title: `Import Test ${crypto.randomUUID()}`, description: "Test job", criteria: [], status: "OPEN" } });
    const email = `day1-${crypto.randomUUID()}@example.test`;
    const csv = `email,name,job_title,stage\n${email},Test Candidate,${job.title},APPLIED\n,Missing Email,${job.title},APPLIED\n`;
    const owner = await signedIn(browser, USERS.owner);
    try {
      await owner.page.goto(`${BASE}/agents/import`);
      await owner.page.getByLabel("Import type").selectOption("candidates");
      await owner.page.getByLabel("CSV file").setInputFiles({ name: "candidates.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
      await owner.page.getByRole("button", { name: "Preview import" }).click();
      await owner.page.getByText("1 to create · 0 to update · 1 rejected").waitFor();
      expect(await db.candidate.findUnique({ where: { email } })).toBeNull();
      const [download] = await Promise.all([owner.page.waitForEvent("download"), owner.page.getByRole("link", { name: "Download row errors" }).click()]);
      const stream = await download.createReadStream();
      let contents = "";
      for await (const chunk of stream) contents += chunk.toString();
      expect(contents).toContain("valid email");
      await owner.page.getByRole("button", { name: "Apply 1 valid row" }).click();
      await owner.page.getByText("1 created · 0 updated · 1 skipped").waitFor();
      expect(await db.candidate.findUnique({ where: { email } })).not.toBeNull();
    } finally { await owner.ctx.close(); }
  }, 90_000);

  it("shows webhook delivery status and refuses employee access", async () => {
    const endpoint = await db.webhookEndpoint.create({ data: { url: `https://example.test/${crypto.randomUUID()}`, secret: "fixture", verbs: ["test"], deliveries: { create: { eventId: "day1-test-event", status: 503, attempts: 3, nextAttemptAt: null } } } });
    const owner = await signedIn(browser, USERS.owner);
    const employee = await signedIn(browser, USERS.engineer);
    try {
      await owner.page.goto(`${BASE}/agents/integrations`);
      const hook = owner.page.locator("li").filter({ has: owner.page.getByRole("heading", { name: endpoint.url }) });
      await hook.getByText("Failed · HTTP 503 · 3 attempts").waitFor();
      expect(await text(employee.page, "/agents/integrations")).toContain("No access");
    } finally { await owner.ctx.close(); await employee.ctx.close(); }
  });

  it("labels the effective saved AI provider instead of the environment default", async () => {
    const org = await db.organisation.findFirstOrThrow();
    const owner = await signedIn(browser, USERS.owner);
    try {
      await db.organisation.update({ where: { id: org.id }, data: { aiConnection: { aiProvider: "http", aiUrl: "https://example.test/v1", aiModel: "fixture" } } });
      await owner.page.goto(`${BASE}/docs/model-card`);
      await owner.page.getByText(/Configured AI provider: http/).waitFor();
    } finally {
      await db.organisation.update({ where: { id: org.id }, data: { aiConnection: org.aiConnection === null ? Prisma.DbNull : org.aiConnection as Prisma.InputJsonValue } });
      await owner.ctx.close();
    }
  });
});
