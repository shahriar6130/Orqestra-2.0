import { beforeEach, expect, it, vi } from "vitest";

const stubs = vi.hoisted(() => ({ local: vi.fn(), end: vi.fn(), workspace: vi.fn(), complete: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: (path: string) => { throw new Error(`REDIRECT ${path}`); } }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/server/office-bootstrap", () => ({ isLocalSetup: stubs.local }));
vi.mock("@/server/session", () => ({ endSession: stubs.end, startSession: vi.fn() }));
vi.mock("@/server/org/setup", () => ({ isSetupComplete: stubs.complete }));
vi.mock("@/server/workspace", () => ({ demoEnabled: vi.fn(), demoDatabaseUrl: vi.fn(), setWorkspace: stubs.workspace }));
vi.mock("@/server/db", () => ({ createClient: vi.fn(), dbForWorkspace: vi.fn() }));
vi.mock("@/server/events", () => ({ emit: vi.fn() }));
vi.mock("@/server/platform/logbook", () => ({ recordLogbookEvent: vi.fn() }));

import { leaveCompany, signOut } from "./session-actions";

beforeEach(() => { vi.clearAllMocks(); stubs.local.mockResolvedValue(true); stubs.end.mockResolvedValue(undefined); stubs.complete.mockResolvedValue(true); });

it("signs out to the role chooser without disconnecting the company", async () => {
  await expect(signOut()).rejects.toThrow("REDIRECT /");
  expect(stubs.end).toHaveBeenCalledOnce();
  expect(stubs.workspace).toHaveBeenCalledWith("real");
});

it("signs out before offering a local company switch", async () => {
  await expect(leaveCompany()).rejects.toThrow("REDIRECT /switch-company");
  expect(stubs.end).toHaveBeenCalledOnce();
  expect(stubs.workspace).toHaveBeenCalledWith("real");
});

it("refuses a hosted company switch and does not report success when logout fails", async () => {
  stubs.local.mockResolvedValueOnce(false);
  await expect(leaveCompany()).rejects.toThrow("REDIRECT /");
  expect(stubs.end).not.toHaveBeenCalled();
  stubs.end.mockRejectedValueOnce(new Error("session store unavailable"));
  await expect(leaveCompany()).rejects.toThrow("session store unavailable");
  expect(stubs.workspace).not.toHaveBeenCalled();
});
