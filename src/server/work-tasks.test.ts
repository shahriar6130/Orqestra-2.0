import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  me: vi.fn(), task: { create: vi.fn(), findUnique: vi.fn(), updateMany: vi.fn() }, user: { findFirst: vi.fn() }, employee: { findUnique: vi.fn() }, emit: vi.fn(),
}));
vi.mock("@/server/guard", () => ({ requireRole: async () => m.me(), Forbidden: class extends Error {} }));
vi.mock("@/server/db", () => ({ db: { workTask: m.task, user: m.user, employee: m.employee } }));
vi.mock("@/server/events", () => ({ emit: m.emit }));

import { actOnTask, createTask, TaskError } from "./work-tasks";

const input = { title: "Prepare Q4 report", description: "Collect numbers from finance and draft the summary.", assigneeId: "emp", dueOn: "2026-12-30", priority: "high" };
const row = (o: Record<string, unknown> = {}) => ({ id: "t1", title: "T", description: "d", state: "PENDING_ACCEPT", forced: false, priority: "normal", dueOn: null, declineReason: null, submissionNote: null, reviewNote: null, createdAt: new Date(), submittedAt: null, completedAt: null, assigner: { id: "boss", name: "Boss" }, assignee: { id: "emp", name: "Emp" }, ...o });

beforeEach(() => { vi.resetAllMocks(); m.user.findFirst.mockResolvedValue({ id: "emp" }); m.task.create.mockResolvedValue({ id: "t1" }); m.task.updateMany.mockResolvedValue({ count: 1 }); });

describe("assigning tasks (issue #55)", () => {
  it("asks a peer to accept, even when they tick 'assign directly'", async () => {
    m.me.mockResolvedValue({ id: "peer", role: "EMPLOYEE" });
    m.employee.findUnique.mockResolvedValue({ manager: { userId: "someone-else" } });
    expect(await createTask({ ...input, force: "on" })).toMatchObject({ state: "PENDING_ACCEPT", forced: false });
    expect(m.task.create.mock.calls[0][0].data).toMatchObject({ state: "PENDING_ACCEPT", forced: false, assignerId: "peer", priority: "high" });
  });

  it("lets the assignee's manager assign directly", async () => {
    m.me.mockResolvedValue({ id: "boss", role: "EMPLOYEE" });
    m.employee.findUnique.mockResolvedValue({ manager: { userId: "boss" } });
    expect(await createTask({ ...input, force: "on" })).toMatchObject({ state: "ACTIVE", forced: true });
    expect(m.task.create.mock.calls[0][0].data).toMatchObject({ state: "ACTIVE", forced: true, respondedAt: expect.any(Date) });
  });

  it("lets admins assign directly to anyone, and keeps your own to-do active", async () => {
    m.me.mockResolvedValue({ id: "adm", role: "ADMIN" });
    expect(await createTask({ ...input, force: "on" })).toMatchObject({ state: "ACTIVE", forced: true });
    m.me.mockResolvedValue({ id: "emp", role: "EMPLOYEE" });
    expect(await createTask(input)).toMatchObject({ state: "ACTIVE", forced: false });
  });

  it("rejects thin titles, missing people and bad dates before writing", async () => {
    m.me.mockResolvedValue({ id: "boss", role: "EMPLOYEE" });
    await expect(createTask({ ...input, title: "x" })).rejects.toThrow(/title/);
    await expect(createTask({ ...input, description: "  " })).rejects.toThrow(/Describe/);
    await expect(createTask({ ...input, dueOn: "31/12/2026" })).rejects.toThrow(/due date/);
    m.user.findFirst.mockResolvedValue(null);
    await expect(createTask(input)).rejects.toThrow(/who the task is for/);
    expect(m.task.create).not.toHaveBeenCalled();
  });
});

describe("acting on tasks", () => {
  it("lets the assignee accept, writing the new state against the old one", async () => {
    m.me.mockResolvedValue({ id: "emp", role: "EMPLOYEE" });
    m.task.findUnique.mockResolvedValue(row());
    await actOnTask("t1", "accept");
    expect(m.task.updateMany).toHaveBeenCalledWith({ where: { id: "t1", state: "PENDING_ACCEPT" }, data: expect.objectContaining({ state: "ACTIVE", respondedAt: expect.any(Date) }) });
    expect(m.emit).toHaveBeenCalledWith("emp", "task.responded", "WorkTask", "t1", { action: "accept" });
  });

  it("will not let someone else, or a forced task's assignee, decline", async () => {
    m.me.mockResolvedValue({ id: "zed", role: "EMPLOYEE" });
    m.task.findUnique.mockResolvedValue(row());
    await expect(actOnTask("t1", "decline", "no")).rejects.toThrow(TaskError);
    m.me.mockResolvedValue({ id: "emp", role: "EMPLOYEE" });
    m.task.findUnique.mockResolvedValue(row({ state: "ACTIVE", forced: true }));
    await expect(actOnTask("t1", "decline", "too busy")).rejects.toThrow(/cannot be declined/);
    expect(m.task.updateMany).not.toHaveBeenCalled();
  });

  it("lets an admin approve someone else's submitted task", async () => {
    m.me.mockResolvedValue({ id: "adm", role: "SUPER_ADMIN" });
    m.task.findUnique.mockResolvedValue(row({ state: "SUBMITTED" }));
    await actOnTask("t1", "approve", "Looks good");
    expect(m.task.updateMany.mock.calls[0][0].data).toMatchObject({ state: "DONE", completedAt: expect.any(Date), reviewNote: "Looks good" });
  });

  it("stops two people acting at once", async () => {
    m.me.mockResolvedValue({ id: "emp", role: "EMPLOYEE" });
    m.task.findUnique.mockResolvedValue(row());
    m.task.updateMany.mockResolvedValue({ count: 0 });
    await expect(actOnTask("t1", "accept")).rejects.toThrow(/just changed/);
    expect(m.emit).not.toHaveBeenCalled();
  });
});
