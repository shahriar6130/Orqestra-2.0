import { expect, test } from "vitest";
import { join } from "node:path";
import { createClient } from "@/server/db";
import { BASE, enabled, launch, signedIn, USERS } from "./helpers";

// Messages (at /inbox), File share and Announcements joined My work with issue #95.
const entries = ["Overview", "My tasks", "Projects", "Salary", "Messages", "File share", "Announcements", "Orqi", "Attendance", "Leave"];
const shots = process.env.ORQ_PORTAL_SHOTS;
const screenshotStyle = "nextjs-portal { visibility: hidden; }";

test.skipIf(!enabled)("employee overview and sidebar lead to personal work only", async () => {
  const browser = await launch();
  try {
    const { page } = await signedIn(browser, USERS.engineer);
    const errors: Error[] = [];
    page.on("pageerror", (error) => errors.push(error));
    const nav = page.locator("#workspace-sidebar nav");
    await nav.getByRole("link", { name: "Overview", exact: true }).waitFor({ timeout: 10_000 });
    expect(await nav.getByRole("link").allTextContents()).toEqual(entries.map((entry) => expect.stringMatching(new RegExp(`^${entry}\\d*$`))));
    expect(await nav.locator('[aria-current="page"]').innerText()).toBe("Overview");
    await nav.getByRole("region", { name: "My work" }).getByRole("link", { name: "Messages" }).waitFor();
    await nav.getByRole("region", { name: "Time & leave" }).getByRole("link", { name: "Attendance" }).waitFor();

    const main = page.getByRole("main");
    const attendance = main.getByRole("region", { name: "Today's attendance" });
    await attendance.getByRole("link", { name: "Attendance history" }).waitFor();
    if (await attendance.getByRole("button", { name: "Check in", exact: true }).isVisible()) {
      await attendance.getByRole("button", { name: "Check in", exact: true }).click();
      await attendance.getByRole("button", { name: "Check out", exact: true }).waitFor();
      await attendance.getByRole("button", { name: "Check out", exact: true }).click();
      await attendance.getByText(/out at/).waitFor();
      const date = await attendance.locator("time").getAttribute("datetime");
      const db = createClient(process.env.DATABASE_URL!);
      try {
        const recorded = await db.attendance.findFirst({
          where: { employee: { user: { email: USERS.engineer } }, workDate: new Date(`${date}T00:00:00Z`) },
          select: { checkInAt: true, checkOutAt: true },
        });
        expect(recorded).toMatchObject({ checkInAt: expect.any(Date), checkOutAt: expect.any(Date) });
      } finally { await db.$disconnect(); }
    }
    if (shots) await page.screenshot({ path: join(shots, "employee-overview.png"), style: screenshotStyle });

    await main.getByRole("link", { name: "My tasks" }).click();
    await page.waitForURL(`${BASE}/portal/tasks`);
    await main.getByRole("link", { name: "Handover & exit history" }).click();
    await page.waitForURL(`${BASE}/exit`);
    await expect.poll(() => nav.locator('[aria-current="location"]').innerText()).toBe("My tasks");
    await expect.poll(() => main.getByRole("link", { name: "Open exit case" }).count()).toBe(0);

    await nav.getByRole("link", { name: "Messages" }).click();
    await page.waitForURL(`${BASE}/inbox`);
    await main.getByRole("heading", { name: "Messages" }).waitFor();
    await nav.getByRole("link", { name: "Overview" }).click();
    await page.waitForURL(`${BASE}/portal`);
    await main.getByRole("link", { name: "Request leave" }).click();
    await page.waitForURL(`${BASE}/portal/leave#request-leave`);
    await main.getByRole("heading", { name: "Request leave" }).waitFor();
    expect(errors).toEqual([]);
  } finally { await browser.close(); }
});

test.skipIf(!enabled)("employee mobile menu keeps every destination and closes on navigation", async () => {
  const browser = await launch();
  try {
    const { page } = await signedIn(browser, USERS.engineer2);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.getByRole("region", { name: "Today's attendance" }).waitFor({ timeout: 10_000 });
    expect(await page.getByRole("main").evaluate((main) => main.scrollWidth <= main.clientWidth)).toBe(true);
    if (shots) await page.screenshot({ path: join(shots, "employee-mobile.png"), style: screenshotStyle });
    await page.getByRole("button", { name: "Open menu" }).click();
    const drawer = page.getByRole("dialog");
    await drawer.getByRole("link", { name: "Overview" }).waitFor();
    expect(await drawer.getByRole("link").allTextContents()).toEqual(entries.map((entry) => expect.stringMatching(new RegExp(`^${entry}\\d*$`))));
    if (shots) await page.screenshot({ path: join(shots, "employee-mobile-menu.png"), style: screenshotStyle });
    await drawer.getByRole("link", { name: "Attendance", exact: true }).click();
    await page.waitForURL(`${BASE}/portal/attendance`);
    await drawer.waitFor({ state: "hidden" });
  } finally { await browser.close(); }
});
