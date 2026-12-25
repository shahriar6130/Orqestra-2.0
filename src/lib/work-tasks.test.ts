import { describe, expect, it } from "vitest";
import { startState, summariseTasks, transition, type TaskCore, type TaskFact } from "./work-tasks";

const t = (o: Partial<TaskCore> = {}): TaskCore => ({ state: "PENDING_ACCEPT", assignerId: "boss", assigneeId: "emp", forced: false, ...o });
const emp = { id: "emp", isAdmin: false }, boss = { id: "boss", isAdmin: false }, admin = { id: "adm", isAdmin: true }, other = { id: "zed", isAdmin: false };

describe("starting a task (issue #55)", () => {
  it("peers must accept; a manager or admin can force; your own to-do starts active", () => {
    expect(startState("a", "b", false, false)).toEqual({ state: "PENDING_ACCEPT", forced: false });
    expect(startState("a", "b", true, false)).toEqual({ state: "PENDING_ACCEPT", forced: false }); // asked to force but may not
    expect(startState("a", "b", true, true)).toEqual({ state: "ACTIVE", forced: true });
    expect(startState("a", "a", false, false)).toEqual({ state: "ACTIVE", forced: false });
  });
});

describe("task transitions", () => {
  it("only the assignee can accept, and only while it waits", () => {
    expect(transition(t(), emp, "accept")).toEqual({ ok: true, state: "ACTIVE", sets: { respondedAt: true } });
    expect(transition(t(), boss, "accept").ok).toBe(false);
    expect(transition(t(), admin, "accept").ok).toBe(false);
    expect(transition(t({ state: "ACTIVE" }), emp, "accept").ok).toBe(false);
  });

  it("declining needs a reason from the assignee", () => {
    expect(transition(t(), emp, "decline", { note: "  " })).toEqual({ ok: false, error: expect.stringMatching(/why/i) });
    expect(transition(t(), emp, "decline", { note: "On leave all week" })).toMatchObject({ ok: true, state: "DECLINED", sets: { declineReason: "On leave all week" } });
    expect(transition(t(), other, "decline", { note: "no thanks" }).ok).toBe(false);
  });

  it("submitting needs a description, and goes to review (or straight to done for your own to-do)", () => {
    const active = t({ state: "ACTIVE" });
    expect(transition(active, emp, "submit", { note: "" }).ok).toBe(false);
    expect(transition(active, emp, "submit", { note: "Report attached in the shared folder" })).toMatchObject({ ok: true, state: "SUBMITTED", sets: { submittedAt: true } });
    expect(transition(active, boss, "submit", { note: "I did it" }).ok).toBe(false);
    expect(transition(t({ state: "PENDING_ACCEPT" }), emp, "submit", { note: "early" }).ok).toBe(false);
    expect(transition(t({ state: "ACTIVE", assignerId: "emp" }), emp, "submit", { note: "finished" })).toMatchObject({ ok: true, state: "DONE", sets: { completedAt: true } });
  });

  it("the sender or an admin reviews: approve finishes it, changes send it back with a reason", () => {
    const sub = t({ state: "SUBMITTED" });
    for (const who of [boss, admin]) expect(transition(sub, who, "approve")).toMatchObject({ ok: true, state: "DONE", sets: { completedAt: true } });
    expect(transition(sub, emp, "approve").ok).toBe(false);
    expect(transition(sub, other, "approve").ok).toBe(false);
    expect(transition(sub, boss, "changes", { note: "" }).ok).toBe(false);
    expect(transition(sub, boss, "changes", { note: "Add the Q3 numbers" })).toMatchObject({ ok: true, state: "ACTIVE", sets: { reviewNote: "Add the Q3 numbers" } });
    expect(transition(t({ state: "ACTIVE" }), boss, "approve").ok).toBe(false);
  });

  it("cancelling is for the sender or an admin, and only before submission", () => {
    expect(transition(t(), boss, "cancel")).toMatchObject({ ok: true, state: "CANCELLED" });
    expect(transition(t({ state: "ACTIVE" }), admin, "cancel").ok).toBe(true);
    expect(transition(t(), emp, "cancel").ok).toBe(false);
    for (const state of ["SUBMITTED", "DONE", "DECLINED", "CANCELLED"] as const) expect(transition(t({ state }), boss, "cancel").ok).toBe(false);
  });
});

describe("task numbers", () => {
  const f = (o: Partial<TaskFact>): TaskFact => ({ id: "x", state: "ACTIVE", assigneeId: "e1", assigneeName: "Nadia", dueOn: null, completedAt: null, priority: "normal", ...o });
  const today = "2026-12-18";
  const s = summariseTasks([
    f({ id: "1", dueOn: "2026-12-10" }),                                    // overdue
    f({ id: "2", dueOn: "2026-12-20" }),                                    // due this week
    f({ id: "3", state: "PENDING_ACCEPT", assigneeId: "e2", assigneeName: "Rafiq", dueOn: "2026-12-30" }),
    f({ id: "4", state: "SUBMITTED", assigneeId: "e2", assigneeName: "Rafiq" }),
    f({ id: "5", state: "DONE", dueOn: "2026-12-05", completedAt: "2026-12-04T10:00:00Z" }), // on time
    f({ id: "6", state: "DONE", dueOn: "2026-12-05", completedAt: "2026-12-07T10:00:00Z" }), // late
    f({ id: "7", state: "DONE", completedAt: "2026-11-30T10:00:00Z" }),     // last month
    f({ id: "8", state: "CANCELLED" }),
  ], today);

  it("counts work by state, deadline and completion", () => {
    expect(s).toMatchObject({ toAnswer: 1, active: 2, awaitingReview: 1, overdue: 1, dueThisWeek: 1, doneThisMonth: 2, onTimeRate: 50 });
  });
  it("lists each person's open, overdue and done tasks, most overdue first", () => {
    expect(s.byPerson).toEqual([
      { id: "e1", name: "Nadia", open: 2, overdue: 1, done: 3 },
      { id: "e2", name: "Rafiq", open: 2, overdue: 0, done: 0 },
    ]);
  });
  it("copes with no tasks", () => {
    expect(summariseTasks([], today)).toMatchObject({ toAnswer: 0, overdue: 0, onTimeRate: null, byPerson: [] });
  });
});

describe("project tasks: start, a separate reviewer, and the project lead", () => {
  const pt = (o: Partial<TaskCore> = {}): TaskCore => ({ state: "ACTIVE", assignerId: "lead", assigneeId: "emp", forced: true, projectId: "p1", reviewerId: "rev", startedAt: false, ...o });
  const lead = { id: "lead", isAdmin: false, isProjectLead: true }, reviewer = { id: "rev", isAdmin: false };

  it("the assignee starts a project task once, and nobody else can", () => {
    expect(transition(pt(), emp, "start")).toEqual({ ok: true, state: "ACTIVE", sets: { startedAt: true } });
    expect(transition(pt({ startedAt: true }), emp, "start").ok).toBe(false);
    expect(transition(pt(), lead, "start").ok).toBe(false);
    expect(transition(pt({ state: "SUBMITTED" }), emp, "start").ok).toBe(false);
    expect(transition(t({ state: "ACTIVE" }), emp, "start").ok).toBe(false); // plain tasks have no start step
  });

  it("goes to review by the named reviewer, who may approve or send it back", () => {
    expect(transition(pt({ startedAt: true }), emp, "submit", { note: "Built and tested" })).toMatchObject({ ok: true, state: "SUBMITTED" });
    const sub = pt({ state: "SUBMITTED", startedAt: true });
    expect(transition(sub, reviewer, "approve")).toMatchObject({ ok: true, state: "DONE" });
    expect(transition(sub, reviewer, "changes", { note: "Handle the empty state" })).toMatchObject({ ok: true, state: "ACTIVE" });
    expect(transition(sub, lead, "approve").ok).toBe(true); // the lead can always step in
    expect(transition(sub, admin, "approve").ok).toBe(true);
    expect(transition(sub, { id: "lead", isAdmin: false }, "approve").ok).toBe(false); // the creator who is not the reviewer or a lead has no say
    expect(transition(sub, emp, "approve").ok).toBe(false);
    expect(transition(sub, other, "changes", { note: "no" }).ok).toBe(false);
  });

  it("skips review only when the assignee is their own reviewer", () => {
    expect(transition(pt({ reviewerId: "emp" }), emp, "submit", { note: "Done it" })).toMatchObject({ ok: true, state: "DONE", sets: { completedAt: true } });
    expect(transition(pt({ reviewerId: null, assignerId: "emp" }), emp, "submit", { note: "Done it" })).toMatchObject({ state: "DONE" });
  });

  it("the reviewer or lead can cancel an open project task", () => {
    expect(transition(pt(), reviewer, "cancel").ok).toBe(true);
    expect(transition(pt(), lead, "cancel").ok).toBe(true);
    expect(transition(pt(), emp, "cancel").ok).toBe(false);
    expect(transition(pt({ state: "DONE" }), lead, "cancel").ok).toBe(false);
  });
});
