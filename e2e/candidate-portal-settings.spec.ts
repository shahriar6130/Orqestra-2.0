import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Browser } from "playwright";
import { createClient } from "../src/server/db";
import { BASE, enabled, launch, signedIn, USERS } from "./helpers";

vi.mock("server-only", () => ({}));
const sent = vi.hoisted(() => ({ send: vi.fn(async (..._args: unknown[]) => ({ sent: true })) }));
vi.mock("@/server/mail", () => ({ sendMail: sent.send }));

describe.skipIf(!enabled)("candidate portal address", () => {
  let browser: Browser;
  const db = createClient(process.env.DATABASE_URL ?? "postgresql://unused");
  beforeAll(async () => { browser = await launch(); });
  afterAll(async () => { await browser?.close(); await db.$disconnect(); });

  it("shows the local jobs link and uses a saved public origin in candidate links", async () => {
    const session = await signedIn(browser, USERS.owner);
    const { savePortalOrigin } = await import("../src/server/public-portal-url");
    try {
      await session.page.goto(`${BASE}/settings?tab=website`);
      const address = session.page.getByLabel("Portal address", { exact: true });
      await address.waitFor();
      const initial = await address.inputValue();
      expect(await session.page.getByRole("link", { name: "Open candidate portal" }).getAttribute("href")).toBe(`${initial}/jobs`);
      await address.fill("https://jobs.example.test");
      await session.page.getByRole("button", { name: "Save address", exact: true }).click();
      await session.page.getByText("Candidate portal address saved.").waitFor();
      await expect.poll(() => session.page.getByRole("link", { name: "Open candidate portal" }).getAttribute("href")).toBe("https://jobs.example.test/jobs");
      const application = await db.application.findFirstOrThrow({ select: { id: true } });
      const { createPortalLink } = await import("../src/server/hiring/portal");
      expect(await createPortalLink(application.id)).toMatch(/^https:\/\/jobs\.example\.test\/portal\//);
      await db.aiInterview.createMany({ data: [{ applicationId: application.id, questionCount: 5 }], skipDuplicates: true });
      const { sendAiInterviewEmail } = await import("../src/server/hiring/mail");
      expect((await sendAiInterviewEmail(application.id)).sent).toBe(true);
      expect(sent.send.mock.calls.at(-1)?.[2]).toContain(`https://jobs.example.test/interview/${application.id}`);
      const { requestAccount } = await import("../src/server/hiring/candidate-auth");
      expect((await requestAccount({ name: "Synthetic Candidate", email: "portal-address@example.test" }, "127.0.0.1")).ok).toBe(true);
      expect(sent.send.mock.calls.at(-1)?.[2]).toContain("https://jobs.example.test/jobs/verify?token=");
      await address.fill("");
      await session.page.getByRole("button", { name: "Save address", exact: true }).click();
      await expect.poll(() => session.page.getByRole("link", { name: "Open candidate portal" }).getAttribute("href")).toBe(`${initial}/jobs`);
    } finally { await savePortalOrigin(""); await session.ctx.close(); }
  }, 90_000);
});
