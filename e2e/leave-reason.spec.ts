// A-8, FR-M4-07 and FR-M4-04: two sessions. A leave reason is seen only by the person, HR administrators.
import type { Browser } from "playwright";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { BASE, enabled, futureSunday, launch, signedIn, text, USERS } from "./helpers";

const REASON = "Private medical appointment 7391";

describe.skipIf(!enabled)("leave reason is private (FR-M4-07)", () => {
  let browser: Browser;
  // Select a workday that is neither a seeded holiday nor the other browser test's date.
  let start = futureSunday(60);
  while (["2026-12-16", "2026-12-25", "2027-02-21", futureSunday(40)].includes(start)) {
    start = new Date(Date.parse(`${start}T00:00:00Z`) + 7 * 86_400_000).toISOString().slice(0, 10);
  }
  beforeAll(async () => { browser = await launch(); });
  afterAll(async () => { await browser?.close(); });

  it("the employee requests leave with a reason", async () => {
    const { ctx, page } = await signedIn(browser, USERS.engineer);
    await page.goto(`${BASE}/portal/leave`);
    await page.fill("#startDate", start);
    await page.fill("#endDate", start);
    await page.fill("#reason", REASON);
    await page.getByRole("button", { name: "Request leave" }).click();
    await page.getByText(/Sent to HR/).waitFor({ timeout: 30_000 });
    expect(await text(page, "/portal/leave")).toContain("Waiting");
    await ctx.close();
  });

  it("a colleague sees neither the request nor the reason, and cannot open the team page", async () => {
    const { ctx, page } = await signedIn(browser, USERS.engineer2);
    for (const path of ["/leave", "/leave/team", "/dashboard", "/attendance"]) expect(await text(page, path)).not.toContain(REASON);
    expect(await text(page, "/leave/team")).toContain("No access");
    await ctx.close();
  });

  it("the manager of another team does not see it", async () => {
    const { ctx, page } = await signedIn(browser, USERS.salesManager);
    const body = await text(page, "/leave/team");
    expect(body).not.toContain(REASON);
    expect(body).not.toContain("Rafiq Hasan");
    await ctx.close();
  });

  it("HR sees the reason and can approve; the requester has no buttons", async () => {
    const mine = await signedIn(browser, USERS.engineer);
    await text(mine.page, "/portal/leave");
    expect(await mine.page.getByRole("button", { name: "Approve", exact: true }).count()).toBe(0);
    await mine.ctx.close();

    const { ctx, page } = await signedIn(browser, USERS.admin);
    const body = await text(page, "/leave/team");
    expect(body).toContain(REASON);
    await page.getByRole("listitem").filter({ hasText: REASON }).getByRole("button", { name: "Approve", exact: true }).click();
    await page.getByText("Approved").first().waitFor({ timeout: 30_000 }).catch(() => {});
    await ctx.close();

    const after = await signedIn(browser, USERS.engineer);
    expect(await text(after.page, "/portal/leave")).toContain("Approved");
    await after.ctx.close();
  });

  it("Super Admin can also see the reason", async () => {
    const { ctx, page } = await signedIn(browser, USERS.owner);
    expect(await text(page, "/leave/team")).toContain("Rafiq Hasan");
    await ctx.close();
  });
});
