import { expect, test, type Browser } from "playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { hash } from "bcryptjs";
import { DateTime } from "luxon";
import { COMPILE_EXAMPLES } from "../src/server/ai/providers/fixtures";
import { createClient } from "../src/server/db";
import { COMPILE_AGENT_PROMPT_VERSION } from "../src/server/ai/prompts/compile-agent-v3";

const url = process.env.AGENT_TEST_DATABASE_URL;
const base = process.env.AGENT_E2E_BASE_URL;
const password = "Local-Agent-Fixture-2026!";

test.use({ channel: process.env.AGENT_E2E_CHANNEL });

async function signIn(browser: Browser, email: string) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(`${base}/${email.startsWith("manager-") ? "employee" : "super-admin"}`);
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.locator("#password").fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL(email.startsWith("manager-") ? "**/portal" : "**/dashboard");
  return { context, page };
}

test("reviews, publishes and runs a handover agent, including when AI is capped", async ({ browser }) => {
  test.skip(!url || !base, "Use AGENT_TEST_DATABASE_URL and AGENT_E2E_BASE_URL for an isolated app and database.");
  test.setTimeout(90_000);
  const client = createClient(url!);
  const suffix = crypto.randomUUID();
  const userIds: string[] = [];
  const employeeIds: string[] = [];
  let agentId: string | undefined;
  let exitCaseId: string | undefined;
  let restoreCap: (() => Promise<unknown>) | undefined;
  try {
    const org = await client.organisation.findFirst() ?? await client.organisation.create({ data: { name: "Test organisation" } });
    const policy = await client.orgPolicy.findFirst() ?? await client.orgPolicy.create({ data: { orgId: org.id } });
    const passwordHash = await hash(password, 4);
    const [author, reviewer, manager, employee] = await Promise.all([
      client.user.create({ data: { name: "Studio author", email: `author-${suffix}@test.invalid`, passwordHash, role: "SUPER_ADMIN" } }),
      client.user.create({ data: { name: "Studio reviewer", email: `reviewer-${suffix}@test.invalid`, passwordHash, role: "SUPER_ADMIN" } }),
      client.user.create({ data: { name: "Studio manager", email: `manager-${suffix}@test.invalid`, passwordHash, role: "EMPLOYEE" } }),
      client.user.create({ data: { name: "Studio leaver", email: `leaver-${suffix}@test.invalid`, role: "EMPLOYEE" } }),
    ]);
    userIds.push(author.id, reviewer.id, manager.id, employee.id);
    const today = DateTime.now().setZone(policy.timezone).toISODate();
    const todayValue = new Date(`${today}T00:00:00.000Z`);
    const managerEmployee = await client.employee.create({ data: { userId: manager.id, title: "Manager", startDate: todayValue } });
    employeeIds.unshift(managerEmployee.id);
    const leaver = await client.employee.create({ data: { userId: employee.id, title: "Developer", startDate: todayValue, managerId: managerEmployee.id } });
    employeeIds.unshift(leaver.id);
    const exit = await client.exitCase.create({ data: { employeeId: leaver.id, lastWorkingDay: todayValue, reasonCode: "resignation" } });
    exitCaseId = exit.id;
    const titles = [`Client handover ${suffix}`, `Deployment handover ${suffix}`];
    await client.exitTask.createMany({ data: titles.map((title) => ({ caseId: exit.id, kind: "HANDOVER", title })) });
    const builder = await signIn(browser, author.email);
    const approver = await signIn(browser, reviewer.email);
    const recipient = await signIn(browser, manager.email);

    // Agent proposals live under Mail since #95.
    await recipient.page.goto(`${base}/inbox/proposals`);
    await expect(recipient.page.getByText("You don’t have any proposals yet.")).toBeVisible();
    await builder.page.goto(`${base}/agents/studio`);
    const examples = builder.page.getByRole("heading", { name: "Example requests" }).locator("..").getByRole("button");
    await expect(examples).toHaveCount(3);
    await expect(builder.page.getByText("0 / 600", { exact: true })).toBeVisible();
    for (const [index, example] of (await examples.all()).entries()) {
      const text = COMPILE_EXAMPLES[index].request;
      await example.click();
      await expect(builder.page.locator("#agent-request")).toBeFocused();
      await expect(builder.page.getByText(`${text.length} / 600`, { exact: true })).toBeVisible();
      await expect(builder.page.getByLabel("What should the agent look for?")).toHaveValue(text);
    }
    const beforeInvalid = await client.agentVersion.count();
    await builder.page.getByLabel("What should the agent look for?").fill("abc");
    await builder.page.getByRole("button", { name: "Compile", exact: true }).click();
    await expect(builder.page.getByRole("alert").filter({ hasText: "Describe the agent in at least 10 characters." })).toBeVisible();
    expect(await client.agentVersion.count()).toBe(beforeInvalid);
    await examples.nth(2).click();
    await builder.page.getByRole("button", { name: "Compile", exact: true }).click();
    await expect(builder.page.getByRole("heading", { name: "Not supported" })).toBeVisible();
    await expect(builder.page.getByText("Pay data is not available to agents, so it is left out.")).toBeVisible();
    await builder.page.getByRole("button", { name: /Tell the manager when someone/ }).click();
    await builder.page.getByRole("button", { name: "Compile", exact: true }).click();
    await expect(builder.page.getByText("Looks at", { exact: true })).toBeVisible();
    await builder.page.getByRole("button", { name: "Run dry run" }).click();
    await expect(builder.page.getByRole("heading", { name: "Dry-run results" })).toBeVisible();
    const preview = builder.page.getByRole("region", { name: "Dry-run results" });
    for (const title of titles) await expect(preview.getByText(title)).toBeVisible();
    await expect(preview.getByText(manager.name).first()).toBeVisible();
    if (process.env.AGENT_E2E_DEMO_STRICT === "1") {
      await expect(builder.page.getByText("2 matching records. Showing 2.")).toBeVisible();
    }
    const additionalTitles = Array.from({ length: 10 }, (_, index) => `Preview-only handover ${suffix} ${index}`);
    await client.exitTask.createMany({ data: additionalTitles.map((title) => ({ caseId: exit.id, kind: "HANDOVER", title })) });
    await builder.page.getByRole("button", { name: "Run dry run" }).click();
    await expect(preview.getByRole("row")).toHaveCount(11); // header plus the maximum ten records
    await expect(builder.page.getByText(/matching records\. Showing 10\./)).toBeVisible();
    const draftId = (await client.agentVersion.findFirstOrThrow({ where: { agent: { authorId: author.id } }, select: { agentId: true } })).agentId;
    expect(await client.agentProposal.count({ where: { agentId: draftId } })).toBe(0);
    await client.exitTask.deleteMany({ where: { caseId: exit.id, title: { in: additionalTitles } } });
    await builder.page.getByRole("button", { name: "Run dry run" }).click();
    await expect(preview.getByText(titles[0])).toBeVisible();
    await builder.page.getByRole("button", { name: "Submit for review" }).click();
    await builder.page.waitForURL("**/agents/review/*");
    const versionId = new URL(builder.page.url()).pathname.split("/").at(-1)!;
    agentId = (await client.agentVersion.findUniqueOrThrow({ where: { id: versionId } })).agentId;
    await expect(builder.page.getByRole("button", { name: "Publish version" })).toBeDisabled();
    await expect(builder.page.getByText("A different admin must approve.")).toBeVisible();

    await approver.page.goto(builder.page.url());
    await expect(approver.page.getByRole("heading", { name: "Dry-run results" })).toBeVisible();
    await approver.page.getByRole("button", { name: "Publish version" }).click();
    await expect(approver.page.getByRole("button", { name: "Run agent", exact: true })).toBeVisible();

    restoreCap = () => client.orgPolicy.update({ where: { id: policy.id }, data: { aiDailyCallCap: policy.aiDailyCallCap } });
    await client.orgPolicy.update({ where: { id: policy.id }, data: { aiDailyCallCap: 0 } });
    await builder.page.goto(`${base}/agents/studio`);
    await builder.page.getByRole("button", { name: /Tell the manager when someone/ }).click();
    await builder.page.getByRole("button", { name: "Compile", exact: true }).click();
    // Issue #46: with AI capped, the built-in rules interpreter compiles the request and says so.
    await expect(builder.page.getByText(/built-in rules interpreter built it/)).toBeVisible();
    await expect(builder.page.getByText("Looks at", { exact: true })).toBeVisible();

    await approver.page.getByRole("button", { name: "Run agent", exact: true }).click();
    await expect(approver.page.getByText(/Last run matched \d+ and created \d+ proposals/)).toBeVisible();
    await recipient.page.reload();
    for (const title of titles) await expect(recipient.page.getByRole("listitem").filter({ hasText: title })).toBeVisible();
    const ruleName = (await client.agentDefinition.findUniqueOrThrow({ where: { id: agentId } })).name;
    const dismissed = recipient.page.getByRole("listitem").filter({ hasText: titles[1] });
    await expect(dismissed).toContainText(ruleName);
    await expect(dismissed).toContainText("Version 1");
    await dismissed.getByText("Dismiss proposal").click();
    await dismissed.getByLabel("Dismissal reason").selectOption({ label: "Already handled" });
    await dismissed.getByLabel("Note (optional)").fill("Completed by the team");
    await dismissed.getByRole("button", { name: "Dismiss", exact: true }).click();
    await expect(dismissed).toContainText("Dismissed");
    const savedDismissal = await client.agentProposal.findFirstOrThrow({ where: { agentId, subjectId: (await client.exitTask.findFirstOrThrow({ where: { caseId: exit.id, title: titles[1] } })).id } });
    expect(JSON.parse(savedDismissal.decisionNote!)).toEqual({ reason: "Already handled", note: "Completed by the team" });
    await recipient.page.getByRole("listitem").filter({ hasText: titles[0] }).getByRole("button", { name: "Accept", exact: true }).click();
    await recipient.page.waitForURL(/\/inbox\/(?!proposals$)[^/]+$/);
    await expect(recipient.page.getByRole("heading", { name: employee.name, level: 1, exact: true })).toBeVisible();

    await approver.page.goto(`${base}/agents`);
    const map = approver.page.getByRole("region", { name: "Workflow map" });
    await map.getByRole("combobox").selectOption(versionId);
    const lastRun = await client.agentRun.findFirstOrThrow({ where: { agentId, versionId, dryRun: false }, orderBy: { startedAt: "desc" } });
    expect(lastRun.matched).toBeGreaterThanOrEqual(titles.length);
    await expect(map).toContainText(`Matched: ${lastRun.matched}`);
    await map.getByRole("button", { name: /Conditions/ }).click();
    await expect(map).toContainText("successor accepted at has no value");
    await map.getByRole("button", { name: "Zoom in" }).click();
    await expect(map).toContainText("115%");
    await map.getByRole("button", { name: "Fit workflow" }).click();
    await expect(map.getByRole("link", { name: "View version" })).toHaveAttribute("href", `/agents/review/${versionId}`);
    const card = approver.page.getByRole("list", { name: "Agents" }).getByRole("listitem")
      .filter({ has: approver.page.locator(`a[href="/agents/review/${versionId}"]`) });
    await expect(card).toContainText("Published");
    await expect(card).toContainText("Last run:");
    await expect(card.getByText("Accepted", { exact: true }).locator("..")).toContainText("1");
    await expect(card.getByText("Dismissed", { exact: true }).locator("..")).toContainText("1");

    await approver.page.goto(`${base}/agents/review/${versionId}`);
    await approver.page.getByRole("link", { name: "Create a new version" }).click();
    await approver.page.getByRole("button", { name: /Remind managers every morning/ }).click();
    await approver.page.getByRole("button", { name: "Compile", exact: true }).click();
    await approver.page.getByRole("button", { name: "Run dry run" }).click();
    await approver.page.getByRole("button", { name: "Submit for review" }).click();
    await approver.page.waitForURL("**/agents/review/*");
    await expect(approver.page.getByText("A different admin must approve.")).toBeVisible();
    const secondVersionUrl = approver.page.url();
    await builder.page.goto(secondVersionUrl);
    await expect(builder.page.getByRole("heading", { name: "Changes from the previous version" })).toBeVisible();
    const change = builder.page.locator("details").filter({ hasText: "Records" });
    await change.locator("summary").click();
    await expect(change).toContainText("exit_task");
    await expect(change).toContainText("leave_request");
    await builder.page.getByLabel("Reason for rejection").fill("Please revise the scope.");
    await builder.page.getByRole("button", { name: "Reject version" }).click();
    await expect(builder.page.getByText("Please revise the scope.")).toBeVisible();
    await expect(builder.page.getByText("Rejected", { exact: true })).toBeVisible();
  } finally {
    await restoreCap?.();
    if (agentId) {
      await client.agentProposal.deleteMany({ where: { agentId } });
      await client.agentRun.deleteMany({ where: { agentId } });
      await client.agentVersion.deleteMany({ where: { agentId } });
      await client.agentDefinition.delete({ where: { id: agentId } });
    }
    if (exitCaseId) {
      await client.exitTask.deleteMany({ where: { caseId: exitCaseId } });
      await client.exitCase.delete({ where: { id: exitCaseId } });
    }
    for (const id of employeeIds) await client.employee.delete({ where: { id } });
    await client.user.deleteMany({ where: { id: { in: userIds } } });
    await client.$disconnect();
  }
});

test("renders Bangla navigation and a keyboard-accessible Studio", async ({ browser }) => {
  test.skip(!url || !base, "Use AGENT_TEST_DATABASE_URL and AGENT_E2E_BASE_URL for an isolated app and database.");
  test.setTimeout(90_000);
  const client = createClient(url!);
  const email = `bangla-admin-${crypto.randomUUID()}@test.invalid`;
  try {
    await client.user.create({ data: { email, name: "Bangla fixture", locale: "bn", role: "SUPER_ADMIN", passwordHash: await hash(password, 4) } });
    const { page } = await signIn(browser, email);
    for (const [route, title] of [
      ["agents", "এজেন্ট"], ["agents/studio", "এজেন্ট স্টুডিও"], ["agents/import", "CSV আমদানি"],
      ["agents/integrations", "ইন্টিগ্রেশন"], ["inbox/proposals", "এজেন্টের প্রস্তাব"], ["reports/impact", "প্রভাব"],
    ]) {
      await page.goto(`${base}/${route}`);
      await expect(page.getByRole("heading", { name: title, level: 1, exact: true })).toBeVisible();
      if (route === "agents/studio") await expect(page.getByLabel("এজেন্ট কী খুঁজবে?")).toBeEnabled();
      const result = await new AxeBuilder({ page }).include("main").withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      expect(result.violations.filter(({ impact }) => impact === "serious" || impact === "critical"), route).toEqual([]);
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(`${base}/agents/studio`);
    const request = page.getByLabel("এজেন্ট কী খুঁজবে?");
    await expect(request).toBeEnabled();
    await request.focus();
    await page.keyboard.press("Tab");
    const compile = page.getByRole("button", { name: "নিয়ম তৈরি করুন", exact: true });
    await expect(compile).toBeFocused();
    expect(await compile.evaluate((element) => getComputedStyle(element).outlineStyle)).toBe("solid");
    await page.getByRole("button", { name: /শিগগির বিদায় নিচ্ছেন/ }).click();
    await compile.click();
    await expect(page.getByText("যা দেখে", { exact: true })).toBeVisible();
  } finally {
    await client.user.deleteMany({ where: { email } });
    await client.$disconnect();
  }
});

test("compiles a rule in Studio using the configured real model", async ({ browser }) => {
  test.skip(process.env.AGENT_REAL_MODEL_E2E !== "1" || !url || !base, "Requires an isolated app configured with a real model and AGENT_REAL_MODEL_E2E=1.");
  test.setTimeout(360_000);
  const client = createClient(url!);
  const email = `model-author-${crypto.randomUUID()}@test.invalid`;
  try {
    await client.user.create({ data: { email, name: "Model test author", role: "SUPER_ADMIN", passwordHash: await hash(password, 4) } });
    const { context, page } = await signIn(browser, email);
    try {
      await page.goto(`${base}/agents/studio`);
      await expect(page.getByText("Mock AI is active.", { exact: false })).toHaveCount(0);
      await page.getByRole("button", { name: /Tell the manager when someone/ }).click();
      await page.getByRole("button", { name: "Compile", exact: true }).click();
      await expect(page.getByText("Looks at", { exact: true })).toBeVisible({ timeout: 300_000 });
      const modelCall = await client.aiCallLog.findFirst({ where: { task: "compile-agent" }, orderBy: { createdAt: "desc" }, select: { model: true, schemaOk: true, error: true, latencyMs: true } });
      expect(await page.getByText(/built-in rules interpreter built it/).count(), `Model call: ${JSON.stringify(modelCall)}`).toBe(0);
      await expect(page.getByText(`AI-assisted · ${COMPILE_AGENT_PROMPT_VERSION}`, { exact: true })).toBeVisible();
      await page.getByRole("button", { name: "Run dry run" }).click();
      await expect(page.getByRole("heading", { name: "Dry-run results" })).toBeVisible();
    } finally { await context.close(); }
  } finally {
    const author = await client.user.findUnique({ where: { email }, select: { id: true } });
    if (author) {
      const agents = await client.agentDefinition.findMany({ where: { authorId: author.id }, select: { id: true } });
      for (const agent of agents) {
        await client.agentProposal.deleteMany({ where: { agentId: agent.id } });
        await client.agentRun.deleteMany({ where: { agentId: agent.id } });
        await client.agentVersion.deleteMany({ where: { agentId: agent.id } });
        await client.agentDefinition.delete({ where: { id: agent.id } });
      }
    }
    await client.user.deleteMany({ where: { email } });
    await client.$disconnect();
  }
});
