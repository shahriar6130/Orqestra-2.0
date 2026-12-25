import { beforeEach, expect, it, vi } from "vitest";
import { getAudienceMember, listAudience, updateAudienceMember } from "./audience";
import { profileInput } from "./audience-policy";

const mocks = vi.hoisted(() => ({
  candidate: { findFirst: vi.fn(), count: vi.fn(), findMany: vi.fn(), updateMany: vi.fn() },
  event: { create: vi.fn() },
  requireRole: vi.fn(async () => ({ id: "admin" })),
}));
vi.mock("@/server/guard", () => ({ requireRole: mocks.requireRole }));
vi.mock("@/server/db", () => ({ db: {
  candidate: mocks.candidate,
  $queryRaw: vi.fn(async () => []),
  $transaction: (run: (tx: typeof mocks) => Promise<boolean>) => run(mocks),
} }));
beforeEach(() => { vi.clearAllMocks(); });

const contact = { name: "Nina", phone: "" };

it.each([undefined, null, "", "  ", 42, { not: null }])("rejects invalid candidate ID %j before querying", async id => {
  expect(await updateAudienceMember(id as string, contact)).toBe(false);
  expect(await getAudienceMember(id as string)).toBeNull();
  expect(mocks.requireRole).not.toHaveBeenCalled();
  expect(mocks.candidate.findFirst).not.toHaveBeenCalled();
  expect(mocks.candidate.updateMany).not.toHaveBeenCalled();
});

it("aborts the transaction if multiple candidates were updated", async () => {
  mocks.candidate.updateMany.mockResolvedValueOnce({ count: 2 });
  await expect(updateAudienceMember("c1", contact)).rejects.toThrow(/multiple candidates/i);
  expect(mocks.event.create).not.toHaveBeenCalled();
});

it("returns false without logging when no visible candidate matches", async () => {
  mocks.candidate.updateMany.mockResolvedValueOnce({ count: 0 });
  expect(await updateAudienceMember("c1", contact)).toBe(false);
  expect(mocks.event.create).not.toHaveBeenCalled();
});

it.each([[0, 1, 0], [26, 2, 25]])("clamps oversized pages for %i matches", async (total, pages, skip) => {
  mocks.candidate.count.mockResolvedValueOnce(total);
  mocks.candidate.findMany.mockResolvedValueOnce([]);
  expect(await listAudience("Nina", 999)).toMatchObject({ page: pages, pages, total });
  expect(mocks.candidate.findMany).toHaveBeenCalledWith(expect.objectContaining({ skip, take: 25 }));
});

it("breaks sign-in timestamp ties by candidate ID", async () => {
  mocks.candidate.count.mockResolvedValueOnce(2);
  await listAudience("", 1);
  expect(mocks.candidate.findMany).toHaveBeenCalledWith(expect.objectContaining({
    orderBy: [{ lastSignedInAt: "desc" }, { id: "asc" }],
  }));
});

it("only edits basic contact details", () => {
  expect(profileInput.parse({ name: " Nina ", phone: " ", email: "other@example.com", passwordHash: "ignored" })).toEqual({ name: "Nina", phone: null });
  expect(profileInput.safeParse({ name: " ", phone: "" }).success).toBe(false);
});

it("selects only names and routing IDs for the list", async () => {
  mocks.candidate.count.mockResolvedValueOnce(1);
  await listAudience("", 1);
  expect(mocks.candidate.findMany.mock.calls[0][0].select).toEqual({ id: true, name: true });
});

it.each([[null, true], ["stored", false]] as const)("only offers setup without a password (%s)", async (passwordHash, needsPassword) => {
  mocks.candidate.findFirst.mockResolvedValueOnce({ id: "c1", passwordHash });
  expect(await getAudienceMember("c1")).toEqual({ id: "c1", needsPassword });
});
