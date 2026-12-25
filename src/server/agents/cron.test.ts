import { beforeEach, expect, it, vi } from "vitest";
import { GET } from "@/app/api/cron/agents/route";

const jobs = vi.hoisted(() => ({
  runDueAgents: vi.fn(async () => ({ ran: 2 })),
  sendWeeklyBriefing: vi.fn(async () => ({ sent: 1 })),
  runRetention: vi.fn(async () => ({ anonymised: 3 })),
}));

vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("@/env", () => ({ getEnv: () => ({ CRON_SECRET: "agent-test-cron-secret" }) }));
vi.mock("@/server/agents", () => jobs);
vi.mock("@/server/reminders", () => ({ runReminders: async () => ({ tasks: 0, leave: 0, pruned: 0 }) }));
vi.mock("@/server/rights", () => ({ runRetention: jobs.runRetention }));

beforeEach(() => vi.clearAllMocks());

it("denies unauthenticated requests before any jobs are called", async () => {
  const result = await GET(new Request("http://localhost/api/cron/agents"));
  expect(result.status).toBe(401);
  expect(jobs.runDueAgents).not.toHaveBeenCalled();
  expect(jobs.sendWeeklyBriefing).not.toHaveBeenCalled();
  expect(jobs.runRetention).not.toHaveBeenCalled();
});

it("uses the authorized route to call scheduling, briefing and the data-rights retention hook", async () => {
  const result = await GET(new Request("http://localhost/api/cron/agents", {
    headers: { authorization: "Bearer agent-test-cron-secret" },
  }));
  expect(result.status).toBe(200);
  expect(await result.json()).toEqual({ agents: { ran: 2 }, briefing: { sent: 1 }, retention: { anonymised: 3 }, reminders: { tasks: 0, leave: 0, pruned: 0 } });
  expect(jobs.runDueAgents).toHaveBeenCalledOnce();
  expect(jobs.sendWeeklyBriefing).toHaveBeenCalledOnce();
  expect(jobs.runRetention).toHaveBeenCalledOnce();
});
