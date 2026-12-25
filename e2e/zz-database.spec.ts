// Real-database checks the PRD asks for (A-8): exit close, candidate anonymisation, double check-in.
// They run inside `npm run e2e`, so DATABASE_URL points at the throwaway database the app is using.
import { DateTime } from "luxon";
import type { Browser } from "playwright";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createClient } from "../src/server/db";
import { BASE, enabled, launch, settled, signedIn, USERS } from "./helpers";

vi.mock("server-only", () => ({}));

describe.skipIf(!enabled)("database behaviour (A-8)", () => {
  let browser: Browser;
  let restoreExit: (() => Promise<void>) | undefined;
  const client = createClient(process.env.DATABASE_URL ?? "");
  beforeAll(async () => { browser = await launch(); });
  afterAll(async () => {
    try { await restoreExit?.(); }
    finally { await browser?.close(); await client.$disconnect(); }
  });

  it("two check-ins at the same moment leave exactly one attendance row (FR-M3-07)", async () => {
    // Check-in is offered only on working days. Make today one in this throwaway database, whatever the
    // calendar says (the demo seed has public holidays such as 16 Dec, and Friday/Saturday weekends), then restore it.
    const policy = await client.orgPolicy.findFirstOrThrow();
    const local = DateTime.now().setZone(policy.timezone);
    const today = new Date(`${local.toISODate()}T00:00:00Z`);
    const holiday = await client.holiday.findUnique({ where: { date: today } });
    // Exercise the case where the application has already cached the original calendar.
    const warmup = await signedIn(browser, USERS.salesperson);
    await warmup.page.goto(`${BASE}/attendance`);
    await settled(warmup.page);
    await warmup.ctx.close();
    if (holiday) await client.holiday.delete({ where: { id: holiday.id } });
    await client.orgPolicy.update({ where: { id: policy.id }, data: { weekendDays: policy.weekendDays.filter((d) => d !== local.weekday % 7) } });
    try {
      const user = await client.user.findUniqueOrThrow({ where: { email: USERS.salesperson }, include: { employee: true } });
      const empId = user.employee!.id;
      await client.attendance.deleteMany({ where: { employeeId: empId, workDate: today } });
      const before = await client.attendance.count({ where: { employeeId: empId } });

      const { ctx, page } = await signedIn(browser, USERS.salesperson);
      const page2 = await ctx.newPage();
      await Promise.all([page.goto(`${BASE}/attendance`), page2.goto(`${BASE}/attendance`)]);
      await Promise.all([settled(page), settled(page2)]);
      const b1 = page.getByRole("button", { name: "Check in", exact: true });
      const b2 = page2.getByRole("button", { name: "Check in", exact: true });
      // Direct fixture changes do not invalidate the server's calendar cache. Reload until it expires.
      await expect.poll(async () => {
        if (await b1.isVisible() && await b2.isVisible()) return true;
        await Promise.all([page.reload(), page2.reload()]);
        await Promise.all([settled(page), settled(page2)]);
        return await b1.isVisible() && await b2.isVisible();
      }, { timeout: 30_000, interval: 1000 }).toBe(true);
      await Promise.all([b1.click(), b2.click()]);
      await page.waitForTimeout(3000);
      const after = await client.attendance.count({ where: { employeeId: empId } });
      expect(after - before).toBe(1);
      await ctx.close();
    } finally {
      await client.orgPolicy.update({ where: { id: policy.id }, data: { weekendDays: policy.weekendDays } });
      if (holiday) await client.holiday.create({ data: { date: holiday.date, name: holiday.name } });
    }
  });

  it("closing an exit case: blocked while access/knowledge tasks are open, then needs a reason for an open handover, then deactivates the login (FR-M5-05)", async () => {
    const c = await client.exitCase.findFirstOrThrow({ where: { state: "OPEN" }, include: { employee: true, tasks: true } });
    const user = await client.user.findUniqueOrThrow({ where: { id: c.employee.userId } });
    restoreExit = async () => {
      await client.exitCase.update({ where: { id: c.id }, data: { state: c.state } });
      await client.employee.update({ where: { id: c.employeeId }, data: { status: c.employee.status, endDate: c.employee.endDate } });
      await client.user.update({ where: { id: user.id }, data: { active: user.active } });
      for (const task of c.tasks) await client.exitTask.update({ where: { id: task.id }, data: { state: task.state } });
    };
    const { ctx, page } = await signedIn(browser, USERS.admin);
    await page.goto(`${BASE}/exit/${c.id}`);
    const close = page.getByRole("button", { name: "Close case and mark as exited" });
    await close.waitFor({ timeout: 30_000 });
    expect(await close.isDisabled()).toBe(true);
    expect((await client.exitCase.findUniqueOrThrow({ where: { id: c.id } })).state).toBe("OPEN");

    await client.exitTask.updateMany({ where: { caseId: c.id, kind: { in: ["ACCESS", "KNOWLEDGE", "ASSET"] } }, data: { state: "DONE" } });
    await page.reload();
    const reason = page.locator("#reason");
    await reason.waitFor({ timeout: 30_000 });
    expect(await page.getByRole("button", { name: "Close case and mark as exited" }).isDisabled()).toBe(true);
    await reason.fill("Successor is on leave; handover finished by email");
    await page.getByRole("button", { name: "Close case and mark as exited" }).click();
    await page.waitForFunction(() => document.body.innerText.length > 0);
    for (let i = 0; i < 20; i++) {
      if ((await client.exitCase.findUniqueOrThrow({ where: { id: c.id } })).state === "DONE") break;
      await page.waitForTimeout(500);
    }
    expect((await client.exitCase.findUniqueOrThrow({ where: { id: c.id } })).state).toBe("DONE");
    expect((await client.employee.findUniqueOrThrow({ where: { id: c.employeeId } })).status).toBe("EXITED");
    expect((await client.user.findUniqueOrThrow({ where: { id: c.employee.userId } })).active).toBe(false);
    // The audit event is written after the state transaction commits.
    await expect.poll(() => client.event.count({ where: { verb: "exit.closed", subjectId: c.id } }), { timeout: 10_000 }).toBeGreaterThan(0);
    await ctx.close();

    // The person can no longer sign in.
    const anon = await browser.newContext();
    const p = await anon.newPage();
    await p.goto(`${BASE}/employee`);
    await p.fill("#email", (await client.user.findUniqueOrThrow({ where: { id: c.employee.userId } })).email);
    await p.fill("#password", "Correct-horse-12");
    await p.click('button[type="submit"]');
    await p.waitForTimeout(4000);
    expect(p.url()).toContain("/employee");
    await anon.close();
  });

  it("anonymising a candidate removes personal data and file text, and keeps the application and event counts (FR-M17-02)", async () => {
    process.env.DATABASE_URL = process.env.DATABASE_URL ?? "";
    const { startAnonymisation } = await import("../src/server/rights");
    const app = await client.application.findFirstOrThrow({ include: { candidate: true } });
    const doc = await client.document.create({ data: { applicationId: app.id, kind: "resume", filename: "cv.pdf", mime: "application/pdf", storageKey: "none/cv.pdf", text: "Ada Example, 12 Some Road, 01700000000" } });
    await client.documentChunk.create({ data: { documentId: doc.id, applicationId: app.id, ord: 0, text: "Ada Example, 12 Some Road" } });

    const apps = await client.application.count({ where: { candidateId: app.candidateId } });
    const events = await client.event.count();
    const result = await startAnonymisation({ applicationId: app.id }, { system: true });
    expect(result).toBeTruthy();

    const cand = await client.candidate.findUniqueOrThrow({ where: { id: app.candidateId } });
    expect(cand.name).not.toBe(app.candidate.name);
    expect(cand.email).not.toBe(app.candidate.email);
    expect(cand.phone).toBeNull();
    expect(await client.documentChunk.count({ where: { applicationId: app.id } })).toBe(0);
    const docs = await client.document.findMany({ where: { applicationId: app.id } });
    for (const d of docs) expect(d.text ?? "").not.toContain("Ada Example");
    expect(await client.application.count({ where: { candidateId: app.candidateId } })).toBe(apps);
    expect(await client.event.count()).toBeGreaterThanOrEqual(events);
  });
});
