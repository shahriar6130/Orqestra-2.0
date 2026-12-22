import { describe, expect, it } from "vitest";
import { boardColumn, canInvite, checkProject, isLead, memberExit, projectProgress, respondToInvite, setProjectState, type MemberCore } from "./projects";

const m = (userId: string, o: Partial<MemberCore> = {}): MemberCore => ({ userId, role: "MEMBER", state: "ACTIVE", ...o });
const team = [m("owner", { role: "LEAD" }), m("ann"), m("bob", { state: "INVITED" }), m("cat", { state: "DECLINED" }), m("dan", { state: "LEFT" }), m("eve", { state: "REMOVED" })];

describe("validating a new project", () => {
  it("needs a name and a description, and a due date that is not before the start", () => {
    expect(checkProject({ name: "Pay run", description: "Move payroll to the new tool and run it twice." })).toMatchObject({ ok: true, value: { name: "Pay run", priority: "normal", goal: null, startOn: null, dueOn: null } });
    expect(checkProject({ name: " ", description: "Long enough text here" }).ok).toBe(false);
    expect(checkProject({ name: "Ab", description: "Long enough text here" }).ok).toBe(false);
    expect(checkProject({ name: "A project", description: "short" }).ok).toBe(false);
    expect(checkProject({ name: "x".repeat(121), description: "Long enough text here" }).ok).toBe(false);
    expect(checkProject({ name: "A project", description: "Long enough text here", startOn: "2026-12-10", dueOn: "2026-12-01" })).toEqual({ ok: false, error: expect.stringMatching(/before/i) });
    expect(checkProject({ name: "A project", description: "Long enough text here", dueOn: "2026-02-31" }).ok).toBe(false);
    expect(checkProject({ name: "A project", description: "Long enough text here", priority: "urgent" })).toMatchObject({ ok: true, value: { priority: "normal" } });
  });
});

describe("who leads, and who can be invited", () => {
  it("only active leads lead", () => {
    expect(isLead(team, "owner")).toBe(true);
    expect(isLead(team, "ann")).toBe(false);
    expect(isLead([m("x", { role: "LEAD", state: "REMOVED" })], "x")).toBe(false);
  });
  it("a lead (or admin) can invite someone new, or someone who declined, left or was removed", () => {
    const ok = (id: string, o: Partial<Parameters<typeof canInvite>[0]> = {}) => canInvite({ projectState: "ACTIVE", members: team, inviteeId: id, actorId: "owner", actorIsAdmin: false, ...o });
    expect(ok("zed")).toEqual({ ok: true, reinvite: false });
    for (const id of ["cat", "dan", "eve"]) expect(ok(id)).toEqual({ ok: true, reinvite: true });
    expect(ok("ann").ok).toBe(false);
    expect(ok("bob")).toEqual({ ok: false, error: expect.stringMatching(/already/i) });
    expect(ok("owner").ok).toBe(false);
    expect(ok("zed", { actorId: "ann" })).toEqual({ ok: false, error: expect.stringMatching(/lead/i) });
    expect(ok("zed", { actorId: "ann", actorIsAdmin: true }).ok).toBe(true);
    expect(ok("zed", { projectState: "COMPLETED" }).ok).toBe(false);
    expect(ok("zed", { projectState: "CANCELLED" }).ok).toBe(false);
    expect(ok("zed", { projectState: "ON_HOLD" }).ok).toBe(true);
  });
});

describe("answering an invitation", () => {
  it("only the invited person answers, once", () => {
    expect(respondToInvite(m("bob", { state: "INVITED" }), "bob", "accept")).toEqual({ ok: true, state: "ACTIVE" });
    expect(respondToInvite(m("bob", { state: "INVITED" }), "ann", "accept").ok).toBe(false);
    expect(respondToInvite(m("ann"), "ann", "accept").ok).toBe(false);
    expect(respondToInvite(m("bob", { state: "INVITED" }), "bob", "decline", "")).toEqual({ ok: false, error: expect.stringMatching(/why/i) });
    expect(respondToInvite(m("bob", { state: "INVITED" }), "bob", "decline", "Fully booked until March")).toEqual({ ok: true, state: "DECLINED", reason: "Fully booked until March" });
  });
});

describe("leaving, and being removed", () => {
  it("a member may leave when nothing is open on them; the owner may not leave", () => {
    expect(memberExit({ member: m("ann"), ownerId: "owner", actorId: "ann", actorIsLead: false, actorIsAdmin: false, openTasks: 0 })).toEqual({ ok: true, state: "LEFT" });
    expect(memberExit({ member: m("ann"), ownerId: "owner", actorId: "ann", actorIsLead: false, actorIsAdmin: false, openTasks: 2 })).toEqual({ ok: false, error: expect.stringMatching(/open task/i) });
    expect(memberExit({ member: m("owner", { role: "LEAD" }), ownerId: "owner", actorId: "owner", actorIsLead: true, actorIsAdmin: false, openTasks: 0 }).ok).toBe(false);
  });
  it("a lead or admin removes someone (their open work is handed over); a plain member cannot", () => {
    expect(memberExit({ member: m("ann"), ownerId: "owner", actorId: "owner", actorIsLead: true, actorIsAdmin: false, openTasks: 3 })).toEqual({ ok: true, state: "REMOVED" });
    expect(memberExit({ member: m("ann"), ownerId: "owner", actorId: "admin", actorIsLead: false, actorIsAdmin: true, openTasks: 0 })).toEqual({ ok: true, state: "REMOVED" });
    expect(memberExit({ member: m("ann"), ownerId: "owner", actorId: "bob", actorIsLead: false, actorIsAdmin: false, openTasks: 0 }).ok).toBe(false);
    expect(memberExit({ member: m("owner", { role: "LEAD" }), ownerId: "owner", actorId: "admin", actorIsLead: false, actorIsAdmin: true, openTasks: 0 }).ok).toBe(false);
    expect(memberExit({ member: m("bob", { state: "INVITED" }), ownerId: "owner", actorId: "owner", actorIsLead: true, actorIsAdmin: false, openTasks: 0 }).ok).toBe(false);
  });
});

describe("closing a project", () => {
  const open = { open: 2 };
  it("completes only when no work is open; a hold can resume; a cancel is final", () => {
    expect(setProjectState("ACTIVE", "complete", { open: 0 })).toEqual({ ok: true, state: "COMPLETED" });
    expect(setProjectState("ACTIVE", "complete", open)).toEqual({ ok: false, error: expect.stringMatching(/2 task/) });
    expect(setProjectState("ACTIVE", "hold", open)).toEqual({ ok: true, state: "ON_HOLD" });
    expect(setProjectState("ON_HOLD", "resume", open)).toEqual({ ok: true, state: "ACTIVE" });
    expect(setProjectState("ACTIVE", "cancel", open)).toEqual({ ok: true, state: "CANCELLED" });
    expect(setProjectState("COMPLETED", "resume", { open: 0 }).ok).toBe(false);
    expect(setProjectState("CANCELLED", "complete", { open: 0 }).ok).toBe(false);
    expect(setProjectState("ACTIVE", "resume", { open: 0 }).ok).toBe(false);
  });
});

describe("the board and the progress", () => {
  const task = (state: string, startedAt: boolean) => ({ state, startedAt }) as Parameters<typeof boardColumn>[0];
  it("puts each task in one column", () => {
    expect(boardColumn(task("PENDING_ACCEPT", false))).toBe("WAITING");
    expect(boardColumn(task("ACTIVE", false))).toBe("TODO");
    expect(boardColumn(task("ACTIVE", true))).toBe("DOING");
    expect(boardColumn(task("SUBMITTED", true))).toBe("REVIEW");
    expect(boardColumn(task("DONE", true))).toBe("DONE");
    expect(boardColumn(task("DECLINED", false))).toBe("CLOSED");
    expect(boardColumn(task("CANCELLED", false))).toBe("CLOSED");
  });
  it("counts progress on tasks that are still part of the plan", () => {
    const rows = [{ state: "DONE" }, { state: "DONE" }, { state: "ACTIVE" }, { state: "SUBMITTED" }, { state: "CANCELLED" }, { state: "DECLINED" }].map((r) => ({ ...r, dueOn: null, startedAt: false })) as never;
    expect(projectProgress(rows, "2026-12-23")).toEqual({ total: 4, done: 2, open: 2, inReview: 1, overdue: 0, percent: 50 });
    expect(projectProgress([], "2026-12-23")).toEqual({ total: 0, done: 0, open: 0, inReview: 0, overdue: 0, percent: 0 });
    const late = [{ state: "ACTIVE", dueOn: "2026-12-01", startedAt: true }, { state: "DONE", dueOn: "2026-12-01", startedAt: true }] as never;
    expect(projectProgress(late, "2026-12-23")).toMatchObject({ overdue: 1, percent: 50 });
  });
});
