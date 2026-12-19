import { it, expect } from "vitest";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { BASE, enabled, launch, signedIn, USERS } from "./helpers";

it.skipIf(!enabled)("uses square controls throughout and edge-to-edge sidebar states", async () => {
  const browser = await launch();
  const results: { route: string; width: number; rounded: string[] }[] = [];
  const shots = process.env.ORQ_BOXY_SHOTS;
  if (shots) await mkdir(shots, { recursive: true });
  try {
    const { ctx, page } = await signedIn(browser, USERS.owner);
    try {
      for (const route of ["/dashboard", "/employees", "/employees/new", "/departments", "/attendance", "/leave/team", "/exit", "/exit/new", "/hiring", "/pipeline", "/hiring/jobs/new", "/agents", "/agents/studio", "/inbox", "/reports", "/logbook", "/logbook/system", "/logbook/accounts", "/settings", "/settings/data", "/settings/database", "/portal", "/portal/attendance", "/portal/leave", "/portal/tasks"]) {
        await page.goto(`${BASE}${route}`, { waitUntil: "domcontentloaded", timeout: 90000 });
        await page.locator("main").waitFor();
        const rounded = await page.locator('[class*="rounded"]:visible').evaluateAll((elements) => elements.filter((node) => !node.matches('img, [data-brand-art], [data-brand-art] *')).filter((node) => [getComputedStyle(node).borderTopLeftRadius, getComputedStyle(node).borderTopRightRadius, getComputedStyle(node).borderBottomLeftRadius, getComputedStyle(node).borderBottomRightRadius].some((radius) => radius !== "0px")).map((node) => node.outerHTML.slice(0, 200)));
        results.push({ route, width: 1280, rounded });
        expect(rounded, route).toEqual([]);
        const active = page.locator('#workspace-sidebar [aria-current="page"]');
        if (await active.count()) {
          const rail = (await page.locator("#workspace-sidebar").boundingBox())!;
          const item = (await active.boundingBox())!;
          expect(Math.abs(item.x - rail.x), route).toBeLessThanOrEqual(1);
          expect(Math.abs(item.width - rail.width), route).toBeLessThanOrEqual(1);
        }
        if (shots) await page.screenshot({ path: join(shots, `${route.slice(1).replaceAll("/", "-")}.png`), animations: "disabled" });
      }
      await page.goto(`${BASE}/hiring/jobs/new`);
      await page.setViewportSize({ width: 390, height: 844 });
      expect(await page.getByLabel("Department", { exact: true }).evaluate((node) => getComputedStyle(node).borderRadius)).toBe("0px");
      if (shots) await page.screenshot({ path: join(shots, "job-mobile.png"), animations: "disabled" });
      await page.getByRole("button", { name: "Open menu" }).click();
      const drawer = page.getByRole("dialog");
      await drawer.getByRole("link", { name: "Hiring", exact: true }).waitFor();
      const active = drawer.locator('[aria-current="page"]');
      const item = (await active.boundingBox())!;
      const rail = (await drawer.locator("aside").boundingBox())!;
      expect(Math.abs(item.width - rail.width)).toBeLessThanOrEqual(1);
      if (shots) await page.screenshot({ path: join(shots, "drawer-mobile.png"), animations: "disabled" });
      await page.keyboard.press("Escape");
    } finally { await ctx.close(); }
    {
    const page = await browser.newPage();
    try {
      for (const route of ["/", "/super-admin", "/admin", "/employee", "/set-password"]) {
        await page.goto(`${BASE}${route}`, { waitUntil: "domcontentloaded", timeout: 90000 });
        const main = page.getByRole("main");
        await main.waitFor();
        const bad = await main.locator('button:visible, input:visible, select:visible').evaluateAll((nodes) => nodes.filter((node) => getComputedStyle(node).borderRadius !== "0px").map((node) => node.outerHTML.slice(0, 120)));
        expect(bad, route).toEqual([]);
        if (shots) await page.screenshot({ path: join(shots, `public-${route.slice(1) || "home"}.png`), animations: "disabled" });
      }
    } finally { await page.close(); }
    }
    if (shots) await writeFile(join(shots, "verification.json"), JSON.stringify(results, null, 2));
  } finally { await browser.close(); }
}, 360000);
