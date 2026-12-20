// A-8: the roles matrix in a browser. Each role opens only the pages its role allows (Plan 5.2).
import { createClient } from "../src/server/db";
import type { Browser } from "playwright";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { BASE, enabled, futureSunday, launch, settled, signedIn, text, USERS } from "./helpers";

const DENIED = "No access";

const MATRIX: { who: keyof typeof USERS; open: string[]; denied: string[] }[] = [
  { who: "owner", open: ["/employees", "/departments", "/settings", "/agents", "/audit", "/logbook", "/hiring", "/leave/team", "/settings/data"], denied: [] },
  { who: "admin", open: ["/employees", "/departments", "/settings", "/attendance", "/hiring", "/leave/team", "/agents", "/agents/studio"], denied: ["/audit", "/logbook", "/settings/data", "/employees/new"] },
  { who: "engManager", open: ["/portal/tasks", "/portal/leave", "/portal/attendance"], denied: ["/employees", "/departments", "/settings", "/audit", "/logbook", "/settings/data", "/leave/team"] },
  { who: "engineer", open: ["/portal", "/portal/leave", "/portal/attendance"], denied: ["/employees", "/settings", "/agents", "/audit", "/logbook", "/leave/team", "/settings/data"] },
];

describe.skipIf(!enabled)("roles matrix in the browser", () => {
  let browser: Browser;
  beforeAll(async () => { browser = await launch(); });
  afterAll(async () => { await browser?.close(); });

  for (const row of MATRIX) {
    it(`${row.who}: opens what the role allows and is refused the rest`, async () => {
      const { ctx, page } = await signedIn(browser, USERS[row.who]);
      for (const p of row.open) expect(await text(page, p), `${row.who} ${p}`).not.toContain(DENIED);
      for (const p of row.denied) expect(await text(page, p), `${row.who} ${p}`).toContain(DENIED);
      await ctx.close();
    });
  }

  it("keeps team workflows in management and personal workflows in the employee portal", async () => {
    const admin = await signedIn(browser, USERS.admin);
    admin.page.setDefaultNavigationTimeout(60_000);
    expect(new URL(admin.page.url()).pathname).toBe("/dashboard");
    await admin.page.goto(`${BASE}/attendance`);
    await admin.page.getByRole("heading", { name: "Team attendance" }).waitFor();
    expect(await admin.page.getByRole("button", { name: /^Check (in|out)$/ }).count()).toBe(0);
    await admin.page.goto(`${BASE}/leave`);
    await admin.page.getByRole("heading", { name: "Team leave" }).waitFor();
    expect(await admin.page.getByRole("button", { name: "Request leave" }).count()).toBe(0);
    // Issue #51: HR admins have no employee portal link, and its pages send them back to the dashboard.
    expect(await admin.page.getByRole("navigation").getByRole("link", { name: "Employee portal" }).count()).toBe(0);
    await admin.page.goto(`${BASE}/portal`);
    await admin.page.waitForURL("**/dashboard");
    await admin.ctx.close();

    const employee = await signedIn(browser, USERS.engineer);
    employee.page.setDefaultNavigationTimeout(60_000);
    expect(new URL(employee.page.url()).pathname).toBe("/portal");
    await employee.page.getByRole("main").getByRole("link", { name: /^Attendance/ }).click();
    await employee.page.waitForURL("**/portal/attendance");
    await employee.page.getByRole("heading", { name: "Attendance", exact: true }).waitFor();
    expect(await employee.page.locator('input[name="date"]').count()).toBe(0);
    await employee.page.goto(`${BASE}/portal/leave`);
    await employee.page.getByRole("button", { name: "Request leave" }).waitFor();
    expect(await employee.page.getByRole("link", { name: "Management dashboard" }).count()).toBe(0);
    const day = futureSunday(40);
    const reason = "Employee portal smoke test";
    await employee.page.locator("#startDate").fill(day);
    await employee.page.locator("#endDate").fill(day);
    await employee.page.locator("#reason").fill(reason);
    await employee.page.getByRole("button", { name: "Request leave" }).click();
    const db = createClient(process.env.DATABASE_URL!);
    try {
      await expect.poll(async () => ({
        recorded: Boolean(await db.leaveRequest.findFirst({ where: { reason, employee: { user: { email: USERS.engineer } } } })),
        error: await employee.page.getByRole("alert").allTextContents(),
      }), { timeout: 10000 }).toMatchObject({ recorded: true });
    } finally { await db.$disconnect(); }
    await employee.ctx.close();
  });

  it("the seeded exit case opens and shows its tasks (A-7)", async () => {
    const { ctx, page } = await signedIn(browser, USERS.admin);
    await page.goto(`${process.env.E2E_BASE_URL}/exit`);
    await page.locator('a[href^="/exit/c"]').first().click();
    await page.waitForURL(/\/exit\/c/, { timeout: 30_000 });
    await settled(page);
    const body = await page.locator("body").innerText();
    expect(body).not.toContain("This page couldn’t load");
    expect(body.toLowerCase()).toContain("handover");
    await ctx.close();
  });

  it("the employee page shows leave balances and the exit case; the day view takes a date; the rights route is guarded (FR-M2-05, FR-M3-05, FR-M17-01)", async () => {
    const base = process.env.E2E_BASE_URL;
    const { ctx, page } = await signedIn(browser, USERS.admin);
    await page.goto(`${base}/employees?q=Tasnim`);
    await page.getByRole("link", { name: "Tasnim Akter" }).click();
    await page.waitForURL(/\/employees\/c/, { timeout: 30_000 });
    await settled(page);
    const body = await page.locator("body").innerText();
    expect(body).toContain("Leave this year");
    expect(body).toContain("Open the exit case");

    await page.goto(`${base}/attendance?date=2026-12-01`);
    expect(await page.locator("input[type=date][name=date]").inputValue()).toBe("2026-12-01");
    expect(await page.locator("body").innerText()).not.toContain("This page couldn’t load");

    const res = await page.request.get(`${base}/api/rights?applicationId=does-not-exist`);
    expect(res.status()).toBe(403);
    const owner = await signedIn(browser, USERS.owner);
    const unknown = await owner.ctx.request.get(`${base}/api/rights?applicationId=does-not-exist`);
    expect(unknown.status()).toBe(404);
    await owner.ctx.close();
    await ctx.close();

    const anon = await browser.newContext();
    const r2 = await anon.request.get(`${base}/api/rights?applicationId=x`);
    expect(r2.status()).toBe(403);
    await anon.close();
  });

  it("signed out, every app page sends the person to the role chooser", async () => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    for (const p of ["/dashboard", "/employees", "/leave", "/settings"]) {
      await page.goto(`${process.env.E2E_BASE_URL}${p}`);
      expect(new URL(page.url()).pathname).toBe("/");
    }
    await ctx.close();
  });
});
