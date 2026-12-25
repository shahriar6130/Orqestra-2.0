import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Browser } from "playwright";
import { createHash, randomBytes } from "node:crypto";
import { createClient } from "../src/server/db";
import { BASE, enabled, launch, signedIn, USERS } from "./helpers";

describe.skipIf(!enabled)("assigned interview access", () => {
  let browser: Browser;
  const db = createClient(process.env.DATABASE_URL ?? "postgresql://unused");
  beforeAll(async () => { browser = await launch(); });
  afterAll(async () => { await browser?.close(); await db.$disconnect(); });

  it("allows an assigned employee to submit once and denies another employee", async () => {
    const app = await db.application.findFirstOrThrow({
      where: { stage: "SCREEN" },
      select: { id: true, candidate: { select: { name: true, email: true } }, job: { select: { criteria: true } } },
    });
    const criteria = app.job.criteria as { id: string; label: string }[];
    expect(criteria.length).toBeGreaterThan(0);
    const employee = await db.user.findUniqueOrThrow({ where: { email: USERS.engineer }, select: { id: true, name: true } });
    const hr = await signedIn(browser, USERS.admin);
    const assigned = await signedIn(browser, USERS.engineer);
    const other = await signedIn(browser, USERS.engineer2);
    try {
      await hr.page.goto(`${BASE}/hiring/applications/${app.id}`);
      const when = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 16);
      await hr.page.getByLabel("Date and time (Dhaka)").fill(when);
      await hr.page.getByLabel("Meeting link, address or phone details (shared with candidate)").fill("Test meeting room for candidate");
      const schedulingForm = hr.page.locator("form").filter({ has: hr.page.getByRole("button", { name: "Schedule interview" }) });
      await schedulingForm.getByRole("checkbox", { name: new RegExp(employee.name) }).check();
      await hr.page.getByRole("button", { name: "Schedule interview" }).click();
      await hr.page.getByText("Interview scheduled.").waitFor();
      await hr.page.getByRole("main").getByText(/appointment email was not confirmed/).waitFor();
      const iv = await db.interview.findFirstOrThrow({ where: { applicationId: app.id, interviewerIds: { has: employee.id } }, orderBy: { scheduledAt: "desc" } });
      expect((await db.application.findUniqueOrThrow({ where: { id: app.id } })).stage).toBe("INTERVIEW");
      expect(iv.meetingDetails).toBe("Test meeting room for candidate");
      expect(iv.mailStatus).toBe("FAILED");
      const token = randomBytes(32).toString("base64url");
      await db.loginToken.create({ data: { kind: "PORTAL", applicationId: app.id, tokenHash: createHash("sha256").update(token).digest("hex"), expiresAt: new Date(Date.now() + 3600000) } });
      const candidateContext = await browser.newContext();
      const candidatePage = await candidateContext.newPage();
      await candidatePage.goto(`${BASE}/portal/${token}`);
      await candidatePage.getByText("Test meeting room for candidate").waitFor();
      expect(await candidatePage.getByText(employee.name).count()).toBe(0);
      await candidateContext.close();

      await assigned.page.goto(`${BASE}/portal/tasks`);
      await assigned.page.getByRole("link", { name: "My interviews" }).click();
      await assigned.page.getByRole("link", { name: new RegExp(app.candidate.name) }).click();
      await assigned.page.getByRole("heading", { name: app.candidate.name }).waitFor();
      await assigned.page.getByText(/After the interview/).waitFor();
      expect(await assigned.page.getByText(app.candidate.email).count()).toBe(0);
      const calendar = await assigned.ctx.request.get(`${BASE}/api/interviews/${iv.id}/ics`);
      expect(calendar.status()).toBe(200);
      expect((await calendar.text()).replace(/\r\n /g, "")).toContain(`/portal/interviews/${iv.id}`);
      expect((await hr.ctx.request.get(`${BASE}/api/interviews/${iv.id}/ics`)).status()).toBe(200);
      expect((await other.ctx.request.get(`${BASE}/api/interviews/${iv.id}/ics`)).status()).toBe(404);
      await other.page.goto(`${BASE}/portal/interviews`);
      expect(await other.page.getByText(app.candidate.name).count()).toBe(0);
      await other.page.goto(`${BASE}/portal/interviews/${iv.id}`);
      expect(await other.page.getByText(app.candidate.name).count()).toBe(0);
      await other.page.goto(`${BASE}/hiring/applications/${app.id}`);
      await other.page.waitForURL("**/portal");

      const stalePage = await assigned.ctx.newPage();
      await stalePage.goto(`${BASE}/portal/interviews/${iv.id}`);
      for (const criterion of criteria) await assigned.page.getByRole("group", { name: criterion.label }).getByLabel(/^3 ·/).check();
      await assigned.page.getByRole("group", { name: "Overall recommendation" }).getByLabel(/^3 ·/).check();
      await db.interview.update({ where: { id: iv.id }, data: { interviewerIds: [] } });
      await assigned.page.getByRole("button", { name: "Save scorecard" }).click();
      await assigned.page.getByRole("alert").getByText(/Only the hiring team or an interviewer/).waitFor();
      expect(await db.scorecard.count({ where: { applicationId: app.id, interviewerId: employee.id } })).toBe(0);
      await db.interview.update({ where: { id: iv.id }, data: { interviewerIds: [employee.id] } });
      await assigned.page.getByRole("button", { name: "Save scorecard" }).click();
      await assigned.page.getByText("Scorecard submitted.").waitFor();
      expect(await db.scorecard.count({ where: { applicationId: app.id, interviewerId: employee.id } })).toBe(1);
      for (const criterion of criteria) await stalePage.getByRole("group", { name: criterion.label }).getByLabel(/^3 ·/).check();
      await stalePage.getByRole("group", { name: "Overall recommendation" }).getByLabel(/^3 ·/).check();
      await stalePage.getByRole("button", { name: "Save scorecard" }).click();
      await stalePage.getByRole("alert").getByText(/already added a scorecard/).waitFor();
      await db.interview.update({ where: { id: iv.id }, data: { interviewerIds: [] } });
      expect((await assigned.ctx.request.get(`${BASE}/api/interviews/${iv.id}/ics`)).status()).toBe(404);
      await assigned.page.reload();
      expect(await assigned.page.getByText(app.candidate.name).count()).toBe(0);
      await hr.page.reload();
      await hr.page.getByLabel(`Move ${app.candidate.name} to`).selectOption("OFFER");
      await hr.page.getByRole("alert").filter({ hasText: "Stage changed, but the candidate email was not sent" }).first().waitFor();
      expect((await db.application.findUniqueOrThrow({ where: { id: app.id } })).stage).toBe("OFFER");
    } finally {
      await Promise.all([hr.ctx.close(), assigned.ctx.close(), other.ctx.close()]);
    }
  }, 180_000);
});
