import { it, expect } from "vitest";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { BASE, enabled, launch, settled, signedIn, USERS } from "./helpers";

// The workspace refresh replaced the square look with rounded corners from shared tokens
// (--radius-control, --radius-card in globals.css). Fields and the selected sidebar item follow them.
it.skipIf(!enabled)("uses the shared rounded radius for fields and inset sidebar states", async () => {
  const browser = await launch();
  const results: { route: string; width: number; square: string[] }[] = [];
  const shots = process.env.ORQ_BOXY_SHOTS;
  if (shots) await mkdir(shots, { recursive: true });
  try {
    const { ctx, page } = await signedIn(browser, USERS.owner);
    try {
      const shell = page.locator("div.workspace-shell");
      const control = await shell.evaluate((node) => getComputedStyle(node).getPropertyValue("--radius-control").trim());
      expect(control).toBe("10px");
      expect(await shell.evaluate((node) => getComputedStyle(node).getPropertyValue("--radius-card").trim())).toBe("18px");
      for (const route of ["/dashboard", "/employees", "/employees/new", "/departments", "/attendance", "/leave/team", "/exit", "/exit/new", "/hiring", "/pipeline", "/hiring/jobs/new", "/agents", "/agents/studio", "/inbox", "/reports", "/logbook", "/logbook/system", "/logbook/accounts", "/settings", "/settings/data", "/settings/database", "/portal", "/portal/attendance", "/portal/leave", "/portal/tasks"]) {
        await page.goto(`${BASE}${route}`, { waitUntil: "domcontentloaded", timeout: 90000 });
        await page.locator("main").waitFor();
        await settled(page);
        const square = await page.locator('main :is(input, select, textarea):visible:not([type="checkbox"], [type="radio"], [type="file"], [type="range"])').evaluateAll((nodes, radius) => nodes.filter((node) => getComputedStyle(node).borderTopLeftRadius !== radius).map((node) => node.outerHTML.slice(0, 200)), control);
        results.push({ route, width: 1280, square });
        expect(square, route).toEqual([]);
        const active = page.locator('#workspace-sidebar [aria-current="page"]');
        if (await active.count()) {
          const rail = (await page.locator("#workspace-sidebar").boundingBox())!;
          const item = (await active.boundingBox())!;
          expect(await active.evaluate((node) => getComputedStyle(node).borderTopLeftRadius), route).toBe(control);
          expect(item.x - rail.x, route).toBeGreaterThan(0);
          expect(item.x + item.width, route).toBeLessThan(rail.x + rail.width);
        }
        expect(await page.locator("main").evaluate((node) => node.clientWidth > 0), route).toBe(true);
      }
      await page.goto(`${BASE}/hiring/jobs/new`);
      await page.setViewportSize({ width: 390, height: 844 });
      expect(await page.getByLabel("Department", { exact: true }).evaluate((node) => getComputedStyle(node).borderTopLeftRadius)).toBe(control);
      if (shots) await page.screenshot({ path: join(shots, "job-mobile.png"), animations: "disabled" });
      await page.getByRole("button", { name: "Open menu" }).click();
      const drawer = page.getByRole("dialog");
      await drawer.getByRole("link", { name: "Hiring", exact: true }).waitFor();
      expect(await drawer.locator('[aria-current="page"]').evaluate((node) => getComputedStyle(node).borderTopLeftRadius)).toBe(control);
      if (shots) await page.screenshot({ path: join(shots, "drawer-mobile.png"), animations: "disabled" });
      await page.keyboard.press("Escape");
      await drawer.waitFor({ state: "hidden" });
    } finally { await ctx.close(); }
    {
    const page = await browser.newPage();
    try {
      for (const route of ["/", "/super-admin", "/admin", "/employee", "/set-password"]) {
        await page.goto(`${BASE}${route}`, { waitUntil: "domcontentloaded", timeout: 90000 });
        const main = page.getByRole("main");
        await main.waitFor();
        const square = await main.locator('input:visible:not([type="checkbox"], [type="radio"]), select:visible, a.office-role-link').evaluateAll((nodes) => nodes.filter((node) => getComputedStyle(node).borderTopLeftRadius === "0px").map((node) => node.outerHTML.slice(0, 120)));
        expect(square, route).toEqual([]);
        if (shots) await page.screenshot({ path: join(shots, `public-${route.slice(1) || "home"}.png`), animations: "disabled" });
      }
    } finally { await page.close(); }
    }
    if (shots) await writeFile(join(shots, "verification.json"), JSON.stringify(results, null, 2));
  } finally { await browser.close(); }
}, 180000);
