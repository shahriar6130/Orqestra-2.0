import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ signIn: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/server/db", () => ({ dbForWorkspace: vi.fn() }));
vi.mock("@/server/hiring/candidate-auth", () => ({ signInDemoCandidate: mocks.signIn }));
vi.mock("@/server/demo/seed", () => ({ DEMO_OWNER_EMAIL: "owner@test.invalid" }));
vi.mock("@/server/session", () => ({ startSession: vi.fn() }));

import { demoEnter } from "./enter";

describe("the demo's one-click candidate sign-in", () => {
  beforeEach(() => mocks.signIn.mockReset().mockResolvedValue(true));

  it("returns to the jobs site or the interview they were opening", async () => {
    expect(await demoEnter("CANDIDATE", "/jobs/apply/abc")).toBe("/jobs/apply/abc");
    expect(await demoEnter("CANDIDATE", "/interview/app_1")).toBe("/interview/app_1");
  });

  it("sends anything else to their applications", async () => {
    for (const to of [null, "", "/dashboard", "//evil.example", "https://evil.example", "/interviewer/x", "/jobsearch", "/interview/x\r\nSet-Cookie: a=b"]) expect(await demoEnter("CANDIDATE", to), String(to)).toBe("/jobs/me");
  });

  it("falls back to the jobs list when the demo candidate cannot be signed in", async () => {
    mocks.signIn.mockResolvedValue(false);
    expect(await demoEnter("CANDIDATE", "/interview/app_1")).toBe("/jobs");
  });
});
