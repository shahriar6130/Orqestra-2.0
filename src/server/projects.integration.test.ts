import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@prisma/client";

// Projects against a real (disposable, local) PostgreSQL, signed in as different people one after another.
const mocks = vi.hoisted(() => ({ me: null as null | { id: string; role: "SUPER_ADMIN" | "ADMIN" | "EMPLOYEE"; locale: string } }));
vi.mock("server-only", () => ({}));
vi.mock("@/server/guard", () => {
  class Forbidden extends Error { constructor(m: string) { super(m); this.name = "Forbidden"; } }
  return { Forbidden, requireRole: async (...roles: string[]) => { if (!mocks.me) throw new Forbidden("signed out"); if (roles.length && !roles.includes(mocks.me.role)) throw new Forbidden("role"); return mocks.me; } };
});

const url = process.env.TEST_DATABASE_URL;
const local = url && ["127.0.0.1", "localhost"].includes(new URL(url).hostname);

describe.skipIf(!local)("projects on a disposable database", () => {
  let db: PrismaClient;
  let P: typeof import("./projects");
  let T: typeof import("./work-tasks");
  const u: Record<"lena" | "mo" | "nia" | "omar" | "hana" | "sam", { id: string; role: "SUPER_ADMIN" | "ADMIN" | "EMPLOYEE"; locale: string }> = {} as never;
  const as = (who: keyof typeof u) => { mocks.me = u[who]; };
  let projectId = "", taskId = "";

  beforeAll(async () => {
    vi.stubEnv("DATABASE_URL", url!);
    db = (await import("@/server/db")).db as unknown as PrismaClient;
    P = await import("./projects");
    T = await import("./work-tasks");
    const mk = async (name: string, role: "SUPER_ADMIN" | "ADMIN" | "EMPLOYEE") => {
      const x = await db.user.create({ data: { name, email: `${crypto.randomUUID()}@test.invalid`, role } });
      return { id: x.id, role, locale: "en" };
    };
    Object.assign(u, { lena: await mk("Lena Senior", "EMPLOYEE"), mo: await mk("Mo Dev", "EMPLOYEE"), nia: await mk("Nia Dev", "EMPLOYEE"), omar: await mk("Omar Outsider", "EMPLOYEE"), hana: await mk("Hana HR", "ADMIN"), sam: await mk("Sam Super", "SUPER_ADMIN") });
  });
  afterAll(async () => { mocks.me = null; vi.unstubAllEnvs(); await db?.$disconnect(); });

  const members = () => db.projectMember.findMany({ where: { projectId }, select: { userId: true, state: true, role: true, roleTitle: true } });
  const stateOf = async (who: keyof typeof u) => (await members()).find((m) => m.userId === u[who].id)?.state;
  const fail = async (fn: () => Promise<unknown>, re: RegExp | string) => { await expect(fn()).rejects.toThrow(re); };

  it("anyone signed in can start a project; the creator leads it and the people they invite get a request", async () => {
    as("lena");
    await fail(() => P.createProject({ name: " ", description: "A fine long description" }), /name/i);
    await fail(() => P.createProject({ name: "Pay run", description: "Move payroll over", invitees: [{ userId: "no-such-user" }] }), /not available/);
    const r = await P.createProject({ name: "Payroll migration", description: "Move payroll to the new tool and run it twice in parallel.", goal: "Two clean runs", priority: "high", dueOn: "2027-03-01", message: "You know the old system best.", invitees: [{ userId: u.mo.id, roleTitle: "Backend" }, { userId: u.nia.id }, { userId: u.mo.id }, { userId: u.lena.id }] });
    projectId = r.id;
    const rows = await members();
    expect(rows).toHaveLength(3); // the duplicate and the creator's own name were ignored
    expect(rows.find((m) => m.userId === u.lena.id)).toMatchObject({ role: "LEAD", state: "ACTIVE" });
    expect(rows.find((m) => m.userId === u.mo.id)).toMatchObject({ role: "MEMBER", state: "INVITED", roleTitle: "Backend" });
    expect(await db.event.count({ where: { subjectId: projectId, verb: "project.created" } })).toBe(1);
    const note = await db.mail.findFirst({ where: { senderId: u.lena.id, recipients: { some: { userId: u.mo.id } } } });
    expect(note?.body).toContain("Payroll migration");
  });

  it("only people on the project (and admins) can open it; an invited person sees their request", async () => {
    as("omar"); await fail(() => P.getProject(projectId), /not on this project/);
    as("mo"); const asMo = await P.getProject(projectId);
    expect(asMo.viewer).toMatchObject({ isMember: false, isLead: false, canInvite: false, canAssign: false });
    expect(asMo.viewer.invite).toMatchObject({ state: "INVITED", roleTitle: "Backend" });
    as("hana"); expect((await P.getProject(projectId)).viewer).toMatchObject({ isAdmin: true, canInvite: true, canClose: true });
    as("sam"); expect((await P.getProject(projectId)).project.name).toBe("Payroll migration");
    as("mo"); await fail(() => P.getProject("nope"), /not found/);
    as("mo"); const mine = await P.listMyProjects();
    expect(mine.requests.map((p) => p.id)).toEqual([projectId]);
    expect(mine.requests[0]).toMatchObject({ invitedBy: "Lena Senior", message: "You know the old system best." });
    expect(mine.active).toHaveLength(0);
    as("omar"); expect((await P.listMyProjects()).requests).toHaveLength(0);
  });

  it("nobody can work on the project until they accept", async () => {
    as("mo");
    await fail(() => P.createProjectTask(projectId, { title: "Early bird", description: "Not allowed yet" }), /only people on the team/i);
    await fail(() => P.addComment({ projectId }, "Hello"), /not on this project/);
  });

  it("accepting joins the team once; declining needs a reason; a decliner loses access", async () => {
    as("mo"); await P.answerInvite(projectId, "accept");
    expect(await stateOf("mo")).toBe("ACTIVE");
    await fail(() => P.answerInvite(projectId, "accept"), /already been answered/);
    as("nia");
    await fail(() => P.answerInvite(projectId, "decline", "  "), /why/i);
    await P.answerInvite(projectId, "decline", "Booked on the audit until March");
    expect(await stateOf("nia")).toBe("DECLINED");
    expect((await members()).find((m) => m.userId === u.nia.id)).toBeDefined();
    await fail(() => P.getProject(projectId), /not on this project/);
    as("omar"); await fail(() => P.answerInvite(projectId, "accept"), /no request/i);
    as("lena");
    expect(await db.mail.count({ where: { senderId: u.mo.id, recipients: { some: { userId: u.lena.id } } } })).toBeGreaterThan(0); // the lead is told
  });

  it("only a lead (or admin) invites; a decliner can be asked again; the same person twice is refused", async () => {
    as("mo"); await fail(() => P.inviteMembers(projectId, [{ userId: u.omar.id }]), /only a project lead/i);
    as("lena");
    await fail(() => P.inviteMembers(projectId, [{ userId: u.mo.id }]), /already on the team/i);
    await fail(() => P.inviteMembers(projectId, []), /choose who/i);
    expect((await P.inviteMembers(projectId, [{ userId: u.nia.id, roleTitle: "QA" }], "Plans changed?")).invited).toBe(1);
    expect(await stateOf("nia")).toBe("INVITED");
    await fail(() => P.inviteMembers(projectId, [{ userId: u.nia.id }]), /already have a request/i);
    as("nia"); await P.answerInvite(projectId, "accept");
    expect(await stateOf("nia")).toBe("ACTIVE");
    expect(await db.projectMember.findFirst({ where: { projectId, userId: u.nia.id } })).toMatchObject({ declineReason: null, roleTitle: "QA" });
    as("hana"); expect((await P.inviteMembers(projectId, [{ userId: u.omar.id }])).invited).toBe(1); // an admin may too
    as("omar"); await P.answerInvite(projectId, "decline", "Not my area");
  });

  it("task lifecycle: to do, started, in review, sent back, approved", async () => {
    as("mo");
    await fail(() => P.createProjectTask(projectId, { title: "Give to Nia", description: "Not allowed for a member", assigneeId: u.nia.id }), /only a project lead/i);
    const own = await P.createProjectTask(projectId, { title: "Mo's own task", description: "Add a row for myself" });
    expect((await db.workTask.findUniqueOrThrow({ where: { id: own.id } }))).toMatchObject({ assigneeId: u.mo.id, reviewerId: u.lena.id, projectId, state: "ACTIVE", forced: false }); // reviewer defaults to the owner
    as("lena");
    await fail(() => P.createProjectTask(projectId, { title: "For an outsider", description: "Omar declined", assigneeId: u.omar.id }), /only give tasks to people on the team/);
    await fail(() => P.createProjectTask(projectId, { title: "ab", description: "too short title", assigneeId: u.mo.id }), /title/i);
    await fail(() => P.createProjectTask(projectId, { title: "Bad hours", description: "Hours must be sane", assigneeId: u.mo.id, estimateHours: 5000 }), /hours/i);
    taskId = (await P.createProjectTask(projectId, { title: "Map the old pay codes", description: "List every pay code and where it is used.", assigneeId: u.mo.id, dueOn: "2027-01-15", priority: "high", estimateHours: 6.3 })).id;
    const row = await db.workTask.findUniqueOrThrow({ where: { id: taskId } });
    expect(row).toMatchObject({ state: "ACTIVE", forced: true, reviewerId: u.lena.id, startedAt: null, estimateHours: 6.5 });

    as("mo");
    let board = (await P.getProject(projectId)).tasks.find((t) => t.id === taskId)!;
    expect(board).toMatchObject({ column: "TODO", stateLabel: "To do" });
    expect(board.actions).toMatchObject({ start: true, submit: true, approve: false, decline: false });
    await T.actOnTask(taskId, "start");
    await fail(() => T.actOnTask(taskId, "start"), /already started/);
    board = (await P.getProject(projectId)).tasks.find((t) => t.id === taskId)!;
    expect(board).toMatchObject({ column: "DOING", stateLabel: "In progress" });
    await fail(() => T.actOnTask(taskId, "submit", " "), /describe/i);
    await T.actOnTask(taskId, "submit", "Pay-code sheet is in the shared folder.");
    expect((await P.getProject(projectId)).tasks.find((t) => t.id === taskId)!.column).toBe("REVIEW");
    await fail(() => T.actOnTask(taskId, "approve"), /only the sender|reviewer|approve/i); // the doer cannot approve their own work

    as("nia"); await fail(() => T.actOnTask(taskId, "approve"), /approve/i);
    as("omar"); await fail(() => T.getTask(taskId), /not your task/);
    as("nia"); expect((await T.getTask(taskId)).task.id).toBe(taskId); // a teammate can read it
    as("lena"); expect((await T.listMyTasks()).sentToReview.map((t) => t.id)).toContain(taskId);
    expect(await T.tasksWaitingCount(u.lena.id)).toBeGreaterThanOrEqual(1);
    await T.actOnTask(taskId, "changes", "Add the contractor codes too.");
    as("mo"); expect((await P.getProject(projectId)).tasks.find((t) => t.id === taskId)!).toMatchObject({ column: "DOING", reviewNote: "Add the contractor codes too." });
    await T.actOnTask(taskId, "submit", "Contractor codes added.");
    as("hana"); // an admin can step in as reviewer
    expect((await T.getTask(taskId)).actions.approve).toBe(true);
    as("lena"); await T.actOnTask(taskId, "approve", "Thanks, clear.");
    expect(await db.workTask.findUniqueOrThrow({ where: { id: taskId } })).toMatchObject({ state: "DONE" });
    await fail(() => T.actOnTask(taskId, "approve"), /no submission/i);
    const view = await P.getProject(projectId);
    expect(view.progress).toMatchObject({ total: 2, done: 1, open: 1, percent: 50 });
    expect(view.members.find((m) => m.userId === u.mo.id)).toMatchObject({ doneTasks: 1, openTasks: 1 });
  });

  it("a named reviewer reviews; the project lead can still step in; a teammate who is neither cannot", async () => {
    as("lena");
    await fail(() => P.createProjectTask(projectId, { title: "Bad reviewer", description: "Reviewer is not on the team", assigneeId: u.mo.id, reviewerId: u.omar.id }), /reviewer must be on the team/i);
    const t = (await P.createProjectTask(projectId, { title: "Write the test plan", description: "Cover the parallel run end to end.", assigneeId: u.mo.id, reviewerId: u.nia.id })).id;
    as("mo"); await T.actOnTask(t, "start"); await T.actOnTask(t, "submit", "Plan is in the wiki.");
    as("lena"); expect((await T.getTask(t)).actions).toMatchObject({ approve: true, changes: true }); // she leads the project though she did not review it
    as("hana"); expect((await T.getTask(t)).actions.approve).toBe(true);
    as("nia"); expect((await T.getTask(t)).actions.approve).toBe(true); // the named reviewer
    as("mo"); expect((await T.getTask(t)).actions.approve).toBe(false);
    as("omar"); await fail(() => T.getTask(t), /not your task/);
    as("nia"); await T.actOnTask(t, "changes", "Add the failure cases.");
    as("mo"); await T.actOnTask(t, "submit", "Failure cases added.");
    as("lena"); await T.actOnTask(t, "approve", "Good.");
    expect(await db.workTask.findUniqueOrThrow({ where: { id: t } })).toMatchObject({ state: "DONE", reviewerId: u.nia.id });
    await db.workTask.delete({ where: { id: t } }); // keep the later counts about the first two tasks
  });

  it("comments: people on the project and admins, on the project and on a task", async () => {
    as("mo"); await P.addComment({ projectId }, "Kicking this off Monday.");
    await P.addComment({ taskId }, "Sheet attached.");
    as("omar"); await fail(() => P.addComment({ projectId }, "Hi"), /not on this project/); await fail(() => P.addComment({ taskId }, "Hi"), /not your task/); await fail(() => P.listTaskComments(taskId), /not your task/);
    as("sam"); await P.addComment({ projectId }, "Looks good.");
    await fail(() => P.addComment({ projectId }, "   "), /write a comment/i);
    await fail(() => P.addComment({}, "Nowhere"), /nothing to comment/i);
    as("nia");
    expect((await P.getProject(projectId)).comments.map((c) => c.body)).toEqual(["Kicking this off Monday.", "Looks good."]);
    expect((await P.listTaskComments(taskId)).map((c) => c.author.name)).toEqual(["Mo Dev"]);
  });

  it("a project on hold takes no new work; resuming restores it", async () => {
    as("lena"); await P.changeProjectState(projectId, "hold");
    await fail(() => P.changeProjectState(projectId, "hold"), /already on hold/);
    await fail(() => P.createProjectTask(projectId, { title: "While on hold", description: "Not now", assigneeId: u.mo.id }), /not active/);
    const open = (await P.getProject(projectId)).tasks.find((t) => t.title === "Mo's own task")!;
    expect(open.actions.start).toBe(false);
    as("mo"); await fail(() => T.actOnTask(open.id, "start"), /not active/);
    as("mo"); await fail(() => P.changeProjectState(projectId, "resume"), /only a project lead/i);
    as("lena"); await P.changeProjectState(projectId, "resume");
    as("mo"); await T.actOnTask(open.id, "start");
  });

  it("leaving needs your open tasks cleared; removing hands them to the owner; the owner cannot go", async () => {
    as("mo"); await fail(() => P.removeMember(projectId, u.mo.id), /open task/i);
    as("nia"); await fail(() => P.removeMember(projectId, u.mo.id), /only a project lead/i);
    as("lena"); await fail(() => P.removeMember(projectId, u.lena.id), /cannot leave/i);
    as("hana"); await fail(() => P.removeMember(projectId, u.lena.id), /cannot leave/i);
    as("nia"); expect((await P.removeMember(projectId, u.nia.id)).left).toBe(true); // Nia has nothing open
    expect(await stateOf("nia")).toBe("LEFT");
    as("nia"); await fail(() => P.getProject(projectId), /not on this project/);
    as("lena");
    expect((await P.removeMember(projectId, u.mo.id)).left).toBe(false);
    expect(await stateOf("mo")).toBe("REMOVED");
    const moved = await db.workTask.findFirstOrThrow({ where: { projectId, title: "Mo's own task" } });
    expect(moved).toMatchObject({ assigneeId: u.lena.id, state: "ACTIVE" });
    expect(await db.workTask.findUniqueOrThrow({ where: { id: taskId } })).toMatchObject({ assigneeId: u.mo.id, state: "DONE" }); // finished work stays theirs
    as("mo"); await fail(() => P.getProject(projectId), /not on this project/);
  });

  it("completing needs every task closed; a closed project accepts nobody new; cancelling closes open tasks", async () => {
    as("lena");
    await fail(() => P.changeProjectState(projectId, "complete"), /1 task is still open/);
    await P.changeProjectState(projectId, "cancel");
    expect((await db.workTask.findMany({ where: { projectId } })).map((t) => t.state).sort()).toEqual(["CANCELLED", "DONE"]);
    await fail(() => P.inviteMembers(projectId, [{ userId: u.nia.id }]), /closed/i);
    await fail(() => P.changeProjectState(projectId, "resume"), /already closed/i);
    await fail(() => P.createProjectTask(projectId, { title: "After close", description: "Nope here" }), /not active/);
    expect((await P.listMyProjects()).closed.map((p) => p.id)).toEqual([projectId]);
    as("hana"); expect((await P.listAllProjects()).projects.find((p) => p.id === projectId)).toMatchObject({ state: "CANCELLED", progress: { done: 1 } });
    as("lena"); await fail(() => P.listAllProjects(), /role/);
  });

  it("a project with no open work completes", async () => {
    as("sam");
    const { id } = await P.createProject({ name: "Quick win", description: "A short project with no tasks at all." });
    await P.changeProjectState(id, "complete");
    expect((await db.project.findUniqueOrThrow({ where: { id } })).completedAt).not.toBeNull();
  });
});
