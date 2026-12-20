import { expect, it } from "vitest";
import { BASE, enabled, launch, PASSWORD, signedIn, USERS } from "./helpers";
import { createClient } from "../src/server/db";

it.skipIf(!enabled)("places creation first and lets HR rename but not merge or delete", async () => {
  const browser = await launch();
  const { ctx, page } = await signedIn(browser, USERS.admin);
  const db = createClient(process.env.DATABASE_URL!);
  try {
    await page.goto(`${BASE}/departments`, { waitUntil: "domcontentloaded" });
    await page.getByRole("link", { name: "Add department", exact: true }).click();
    await page.waitForURL("**/departments/new");
    const add = page.getByRole("region", { name: "Add department", exact: true });
    const name = `Customer Care ${Date.now()}`;
    await add.getByLabel("Department name").fill(name);
    await add.getByLabel("Your password").fill(PASSWORD);
    await add.getByRole("button", { name: "Add department", exact: true }).click();
    await page.waitForURL(`${BASE}/departments`);
    await page.getByRole("region", { name: "Department list" }).getByText(name, { exact: true }).waitFor();
    const job = await db.job.create({ data: { title: "Department rename fixture", department: name, workMode: "onsite", description: "Verify job labels remain linked after renaming.", criteria: [] } });
    await page.getByLabel(`Rename ${name}`, { exact: true }).click();
    const edit = page.locator("details[open]");
    await edit.getByLabel("Department name").fill(`${name} renamed`);
    await edit.getByRole("button", { name: "Save name", exact: true }).click();
    await page.getByRole("status").filter({ hasText: "Department renamed." }).waitFor();
    expect(await db.department.findUnique({ where: { name: `${name} renamed` } })).toBeTruthy();
    expect((await db.job.findUniqueOrThrow({ where: { id: job.id } })).department).toBe(`${name} renamed`);
    expect(await page.getByRole("region", { name: "Department mergers" }).count()).toBe(0);
    expect(await page.getByRole("button", { name: /delete/i }).count()).toBe(0);
    await page.screenshot({ path: `${process.env.HOME}/.hermes/cache/scratch/departments-hr.png`, animations: "disabled" });
  } finally { await ctx.close(); await db.$disconnect(); await browser.close(); }
}, 180000);

it.skipIf(!enabled)("safely merges departments as Super Admin, preserves history, and blocks deletion", async () => {
  const db = createClient(process.env.DATABASE_URL!);
  const source = await db.department.create({ data: { name: `Source ${Date.now()}` } });
  const target = await db.department.create({ data: { name: `Destination ${Date.now()}` } });
  const employee = await db.employee.findFirstOrThrow({ where: { user: { email: USERS.engineer } } });
  await db.employee.update({ where: { id: employee.id }, data: { departmentId: source.id } });
  const job = await db.job.create({ data: { title: "Merger job fixture", department: source.name, workMode: "onsite", description: "Fixture for preserving job records during a merger.", criteria: [] } });
  const browser = await launch();
  const { ctx, page } = await signedIn(browser, USERS.owner);
  try {
    await page.goto(`${BASE}/departments`, { waitUntil: "domcontentloaded" });
    const root = page.locator('div[lang][data-role-theme="super-admin"]');
    // The workspace refresh dropped the separate Super Admin colours; the shell still carries the role marker.
    expect(await root.count()).toBe(1);
    const merger = page.getByRole("region", { name: "Department mergers", exact: true });
    await merger.getByLabel("Source department", { exact: true }).selectOption(source.id);
    await merger.getByLabel("Destination department", { exact: true }).selectOption(target.id);
    const confirm = merger.getByRole("button", { name: "Confirm merger", exact: true });
    expect(await confirm.isDisabled()).toBe(true);
    await merger.getByLabel(`Type ${source.name} to confirm`, { exact: true }).fill("wrong source");
    await merger.getByRole("checkbox").check();
    expect(await confirm.isDisabled()).toBe(true);
    await merger.getByLabel(`Type ${source.name} to confirm`, { exact: true }).fill(source.name);
    await page.screenshot({ path: `${process.env.HOME}/.hermes/cache/scratch/departments-super-admin.png`, animations: "disabled" });
    await page.setViewportSize({ width: 390, height: 844 });
    await merger.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${process.env.HOME}/.hermes/cache/scratch/departments-mobile.png`, animations: "disabled" });
    await confirm.click();
    await page.getByRole("status").filter({ hasText: "Departments merged." }).waitFor();
    expect(await db.department.findUnique({ where: { id: source.id }, select: { mergedIntoId: true } })).toEqual({ mergedIntoId: target.id });
    expect((await db.employee.findUniqueOrThrow({ where: { id: employee.id } })).departmentId).toBe(target.id);
    expect((await db.job.findUniqueOrThrow({ where: { id: job.id } })).department).toBe(target.name);
    expect(await db.event.count({ where: { verb: "department.merged", subjectId: source.id } })).toBe(1);
    await page.getByRole("region", { name: "Merged departments", exact: true }).getByText(source.name, { exact: true }).waitFor();
    await expect(db.department.delete({ where: { id: target.id } })).rejects.toThrow();
    await expect(db.department.delete({ where: { id: source.id } })).rejects.toThrow();
    await expect(db.employee.update({ where: { id: employee.id }, data: { departmentId: source.id } })).rejects.toThrow();
    await expect(db.job.update({ where: { id: job.id }, data: { department: source.name } })).rejects.toThrow();
    await page.goto(`${BASE}/hiring/jobs/new`);
    const select = page.getByLabel("Department", { exact: true });
    expect(await select.locator("option", { hasText: source.name }).count()).toBe(0);
    expect(await select.locator("option", { hasText: target.name }).count()).toBe(1);
  } finally { await ctx.close(); await db.$disconnect(); await browser.close(); }
}, 180000);
