import type { Browser } from "playwright";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient } from "../src/server/db";
import { BASE, enabled, launch, PASSWORD, signedIn, USERS } from "./helpers";

describe.skipIf(!enabled)("three workspace operations", () => {
  let browser: Browser;
  beforeAll(async () => { browser = await launch(); });
  afterAll(async () => { await browser?.close(); });

  it("lets a Super Admin dry-run a draft without publishing it", async () => {
    const { ctx, page } = await signedIn(browser, USERS.owner);
    const db = createClient(process.env.DATABASE_URL!);
    try {
      await page.goto(`${BASE}/agents/studio`, { waitUntil: "domcontentloaded" });
      const request = "Tell the manager when someone who is leaving soon still has a handover nobody has accepted.";
      await page.getByLabel("What should the agent look for?").fill(request);
      await page.getByRole("button", { name: "Compile" }).click();
      await expect.poll(async () => ({
        preview: await page.getByRole("button", { name: "Run dry run", exact: true }).count(),
        errors: (await page.getByRole("main").getByRole("alert").allTextContents()).map((text) => text.trim()).filter(Boolean),
      }), { timeout: 30_000 }).toEqual({ preview: 1, errors: [] });
      await page.getByRole("button", { name: "Run dry run", exact: true }).click();
      await page.getByRole("heading", { name: "Dry-run results" }).waitFor();
      const draft = await db.agentDefinition.findFirstOrThrow({ where: { versions: { some: { request } } }, include: { runs: true } });
      expect(draft.status).toBe("DRAFT");
      expect(draft.runs.length).toBeGreaterThan(0);
      expect(draft.runs.every((run) => run.dryRun)).toBe(true);
    } finally { await ctx.close(); await db.$disconnect(); }
  });

  it.each([USERS.admin, USERS.owner])("%s can create and publish a job", async (email) => {
    const { ctx, page } = await signedIn(browser, email);
    const db = createClient(process.env.DATABASE_URL!);
    try {
      await page.goto(`${BASE}/hiring/jobs/new`);
      const title = `Service Specialist ${Date.now()}`;
      await page.getByLabel("Job title").fill(title);
      await page.getByLabel("Description").fill("Work with the support team to resolve customer issues.");
      for (const [i, criterion] of ["Answer customer requests", "Write incident reports", "Use a help desk", "Escalate outages"].entries()) {
        await page.getByLabel(`Criterion ${i + 1}`, { exact: true }).fill(criterion);
      }
      await page.getByRole("button", { name: "Create job", exact: true }).click();
      await page.waitForURL(`${BASE}/hiring`, { timeout: 30_000 });
      await page.getByRole("link", { name: title, exact: true }).click();
      await page.waitForURL(/\/hiring\/jobs\/c\w+$/, { timeout: 30_000 });
      const id = new URL(page.url()).pathname.split("/").at(-1)!;
      await page.getByRole("button", { name: "Publish", exact: true }).click();
      await expect.poll(async () => (await db.job.findUnique({ where: { id } }))?.status).toBe("OPEN");
    } finally {
      await ctx.close();
      await db.$disconnect();
    }
  });

  it.each([USERS.admin, USERS.owner])("%s can create a department", async (email) => {
    const { ctx, page } = await signedIn(browser, email);
    try {
      const name = `Platform Support ${Date.now()}`;
      await page.goto(`${BASE}/departments/new`);
      await page.getByRole("textbox", { name: "Department name", exact: true }).filter({ visible: true }).fill(name);
      await page.getByLabel("Your password").fill(PASSWORD);
      await page.getByRole("button", { name: "Add department", exact: true }).click();
      await page.getByRole("region", { name: "Department list" }).getByText(name, { exact: true }).waitFor();
    } finally { await ctx.close(); }
  });

  it("shows assigned tasks in the employee portal rather than the management workspace", async () => {
    const db = createClient(process.env.DATABASE_URL!);
    const task = await db.exitTask.findFirstOrThrow({ where: { kind: "HANDOVER", state: "OPEN", ownerId: { not: null }, owner: { user: { role: "EMPLOYEE" } } } });
    const employee = await db.employee.findUniqueOrThrow({ where: { id: task.ownerId! }, select: { user: { select: { email: true } } } });
    await db.$disconnect();
    const { ctx, page } = await signedIn(browser, employee.user.email);
    try {
      await page.goto(`${BASE}/portal/tasks`);
      await page.getByRole("heading", { name: "My tasks" }).waitFor();
      const own = page.getByRole("link", { name: task.title, exact: true });
      await own.waitFor();
      await own.click();
      await page.waitForURL(/\/exit\/[^/]+#task-/);
    } finally { await ctx.close(); }
  });
});
