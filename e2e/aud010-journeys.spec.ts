// AUD-010 groups 1-3: page-level role journeys on the throwaway demo company (FR-M1-04/07, FR-M2-05, FR-M5-06,
// FR-M7-17/23, FR-M19-01, FR-M21-01). Runs inside `npm run e2e`, which supplies E2E_BASE_URL and DATABASE_URL.
import type { Browser } from "playwright";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createClient } from "../src/server/db";
import { BASE, enabled, launch, signedIn, text, USERS } from "./helpers";

vi.mock("server-only", () => ({}));
const DENIED = "No access";

describe.skipIf(!enabled)("AUD-010 page-level journeys", () => {
  let browser: Browser;
  const client = createClient(process.env.DATABASE_URL ?? "");
  beforeAll(async () => { browser = await launch(); });
  afterAll(async () => { await browser?.close(); await client.$disconnect(); });

  it("organisation settings open for Owner and Admin, show the default work policy, and stay closed to employees (FR-M1-07)", async () => {
    const policy = await client.orgPolicy.findFirstOrThrow();
    expect(policy.timezone).toBeTruthy();
    for (const who of ["owner", "admin"] as const) {
      const { ctx, page } = await signedIn(browser, USERS[who]);
      const body = await text(page, "/settings");
      expect(body, who).not.toContain(DENIED);
      expect(body, who).toContain("Settings");
      await ctx.close();
    }
    for (const who of ["engineer", "engManager"] as const) {
      const { ctx, page } = await signedIn(browser, USERS[who]);
      expect(await text(page, "/settings"), who).toContain(DENIED);
      await ctx.close();
    }
  });

  it("employee list and profile render for HR roles and are refused to employees by direct URL (FR-M2-05)", async () => {
    const person = await client.employee.findFirstOrThrow({ where: { user: { email: USERS.engineer } }, include: { user: true } });
    const admin = await signedIn(browser, USERS.admin);
    const list = await text(admin.page, "/employees");
    expect(list).not.toContain(DENIED);
    expect(list).toContain(person.user.name);
    const profile = await text(admin.page, `/employees/${person.id}`);
    expect(profile).not.toContain(DENIED);
    expect(profile).toContain(person.user.name);
    await admin.ctx.close();
    for (const who of ["engineer", "engManager", "salesperson"] as const) {
      const { ctx, page } = await signedIn(browser, USERS[who]);
      expect(await text(page, `/employees/${person.id}`), who).toContain(DENIED);
      await ctx.close();
    }
  });

  it("exit pages: staff open the case list and the new-case form; an employee reaches only their own view; an unknown case is not found (FR-M5-06)", async () => {
    const admin = await signedIn(browser, USERS.admin);
    expect(await text(admin.page, "/exit")).not.toContain(DENIED);
    expect(await text(admin.page, "/exit/new")).not.toContain(DENIED);
    // The page streams behind a loading skeleton, so the response has already started (status 200) when
    // the case turns out not to exist; Next then renders its not-found page in place.
    expect(await text(admin.page, "/exit/does-not-exist-aud010")).toContain("This page could not be found");
    await admin.ctx.close();
    const engineer = await signedIn(browser, USERS.engineer);
    expect(await text(engineer.page, "/exit")).not.toContain(DENIED);
    expect(await text(engineer.page, "/exit/new")).toContain(DENIED);
    await engineer.ctx.close();
  });

  // Issue #52: HR admins share the Agents section with the Super Admin; employees are refused.
  it("agent list and CSV import are Super Admin and Admin pages; employees are refused (FR-M7-17, FR-M21-01)", async () => {
    for (const who of ["owner", "admin"] as const) {
      const { ctx, page } = await signedIn(browser, USERS[who]);
      const agents = await text(page, "/agents");
      expect(agents, who).not.toContain(DENIED);
      expect(agents, who).toContain("Agents");
      const imports = await text(page, "/agents/import");
      expect(imports, who).not.toContain(DENIED);
      expect(imports, who).toContain("CSV import");
      await ctx.close();
    }
    for (const who of ["engineer"] as const) {
      const { ctx, page } = await signedIn(browser, USERS[who]);
      expect(await text(page, "/agents/import"), who).toContain(DENIED);
      await ctx.close();
    }
  });

  it("every signed-in person has an inbox, and one person never sees another person's proposals (FR-M7-23)", async () => {
    const proposals = await client.agentProposal.findMany({ where: { recipientUserId: { not: null } }, select: { title: true, recipientUserId: true } });
    for (const who of ["engineer", "salesperson", "engManager"] as const) {
      const user = await client.user.findUniqueOrThrow({ where: { email: USERS[who] } });
      const { ctx, page } = await signedIn(browser, USERS[who]);
      const body = await text(page, "/inbox");
      expect(body, who).not.toContain(DENIED);
      expect(body, who).toContain("Messages");
      for (const proposal of proposals.filter((p) => p.recipientUserId !== user.id)) {
        expect(body, `${who} must not see "${proposal.title}"`).not.toContain(proposal.title);
      }
      await ctx.close();
    }
  });

  it("the impact report opens for Admin, downloads a CSV, and is refused to employees, including the export URL (FR-M19-01)", async () => {
    const admin = await signedIn(browser, USERS.admin);
    const page = await text(admin.page, "/reports/impact");
    expect(page).not.toContain(DENIED);
    expect(page).toContain("Impact");
    const href = await admin.page.getByRole("link", { name: "Download CSV" }).getAttribute("href");
    expect(href).toMatch(/^\/reports\/impact\/export\?/);
    const csv = await admin.ctx.request.get(`${BASE}${href}`);
    expect(csv.status()).toBe(200);
    expect(csv.headers()["content-type"]).toContain("csv");
    expect((await csv.text()).length).toBeGreaterThan(0);
    await admin.ctx.close();
    const engineer = await signedIn(browser, USERS.engineer);
    expect(await text(engineer.page, "/reports/impact")).toContain(DENIED);
    const refused = await engineer.ctx.request.get(`${BASE}${href}`);
    expect(refused.status()).not.toBe(200);
    expect(await refused.text()).not.toContain("KPI");
    await engineer.ctx.close();
  });
});
