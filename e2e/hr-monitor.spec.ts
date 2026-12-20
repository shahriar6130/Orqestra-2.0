import { it, expect } from "vitest";
import { BASE, enabled, fillCriteria, launch, settled, signedIn, USERS } from "./helpers";
import { createClient } from "../src/server/db";

it.skipIf(!enabled)("HR can select a department, save it, and search attendance with analytics and history", async () => {
  const browser = await launch();
  const db = createClient(process.env.DATABASE_URL!);
  try {
    for (const email of [USERS.admin, USERS.owner]) {
      const { ctx, page } = await signedIn(browser, email);
      try {
        await page.goto(`${BASE}/hiring/jobs/new`, { waitUntil: "domcontentloaded", timeout: 90000 });
        const department = page.getByLabel("Department", { exact: true });
        await department.selectOption({ label: "Engineering" });
        const title = `Department selection ${email} ${Date.now()}`;
        await page.getByLabel("Job title").fill(title);
        await page.getByLabel("Description", { exact: true }).fill("Build and maintain our software engineering products.");
        await fillCriteria(page, [1, 2, 3, 4].map((i) => `Engineering competency ${i}`));
        await page.getByRole("button", { name: "Create job", exact: true }).click();
        await page.waitForURL(`${BASE}/hiring`);
        await page.getByRole("link", { name: title, exact: true }).waitFor();
        expect(await page.getByRole("button", { name: "Create job", exact: true }).count()).toBe(0);
        expect((await db.job.findFirstOrThrow({ where: { title } })).department).toBe("Engineering");
        await page.getByRole("link", { name: title, exact: true }).click();
        await page.waitForURL(/\/hiring\/jobs\/c\w+$/);
        await expect.poll(() => page.getByLabel("Department", { exact: true }).inputValue()).toBe("Engineering");
        await page.goto(`${BASE}/attendance`);
        await page.getByRole("region", { name: "Attendance analytics" }).waitFor();
        await page.getByLabel("Filter department").selectOption("Engineering");
        await page.getByLabel("Filter attendance status").selectOption("late");
        await page.getByRole("button", { name: "Clear filters" }).click();
        await page.getByRole("searchbox", { name: "Search employees" }).fill("rafiq.hasan");
        await page.getByRole("status").filter({ hasText: "1 of 1 employees" }).waitFor();
        await page.getByRole("link", { name: "Rafiq Hasan", exact: true }).click();
        await page.waitForURL(/\/employees\/c\w+$/);
        await page.getByRole("heading", { name: "Rafiq Hasan", exact: true }).waitFor();
        if (email === USERS.admin) {
          await page.screenshot({ path: `${process.env.HOME}/.hermes/cache/scratch/orq-attendance-desktop.png`, animations: "disabled" });
          await page.setViewportSize({ width: 390, height: 844 });
          await page.screenshot({ path: `${process.env.HOME}/.hermes/cache/scratch/orq-attendance-mobile.png`, animations: "disabled" });
          await page.setViewportSize({ width: 1280, height: 800 });
        }
        await page.getByRole("heading", { name: "Recent leave requests" }).waitFor();
      } finally { await ctx.close(); }
    }
    const { ctx, page } = await signedIn(browser, USERS.engineer);
    try {
      await page.goto(`${BASE}/attendance?employee=anything`);
      await settled(page);
      expect(new URL(page.url()).pathname).toBe("/portal/attendance");
      expect(await page.getByRole("searchbox", { name: "Search employees" }).count()).toBe(0);
    } finally { await ctx.close(); }
  } finally { await db.$disconnect(); await browser.close(); }
}, 240000);
