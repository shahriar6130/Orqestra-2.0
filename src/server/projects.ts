// Projects: an employee (usually a senior) starts a project and invites colleagues. Each invited person gets a request and
// answers it; the accepted team works the project's tasks on a board. Every function starts with requireRole, scopes by the
// signed-in person, and writes an audit event. Super Admin and HR Admin can see and step into every project.
import { Prisma } from "@prisma/client";
import { can, rolesFor } from "@/lib/roles";
import {
  boardColumn, canInvite, checkProject, isLead, memberExit, projectProgress, respondToInvite, setProjectState, MEMBER_STATE_LABEL, PROJECT_STATE_LABEL, ROLE_TITLE_MAX, TEXT_MAX,
  type BoardColumn, type MemberCore, type MemberRole, type MemberState, type ProjectState,
} from "@/lib/projects";
import { PRIORITIES, TITLE_MAX, TEXT_MAX as TASK_TEXT_MAX, type Priority } from "@/lib/work-tasks";
import { todayIn } from "@/lib/format";
import { db } from "@/server/db";
import { emit } from "@/server/events";
import { Forbidden, requireRole, type SessionUser } from "@/server/guard";
import { actionsFor, type TaskActions, type TaskView } from "@/server/work-tasks";

export class ProjectError extends Error {}

const todayYmd = () => todayIn();
const ymd = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);

export type Invitee = { userId: string; roleTitle?: string };
export type MemberView = {
  id: string; userId: string; name: string; designation: string | null; role: MemberRole; roleTitle: string | null; state: MemberState; stateLabel: string;
  message: string | null; invitedBy: string; invitedAt: string; respondedAt: string | null; declineReason: string | null; openTasks: number; doneTasks: number;
};
export type CommentView = { id: string; author: { id: string; name: string }; body: string; createdAt: string };
export type ProjectCard = {
  id: string; name: string; description: string; state: ProjectState; stateLabel: string; priority: string; dueOn: string | null;
  owner: { id: string; name: string }; team: number; progress: ReturnType<typeof projectProgress>; myState: MemberState | null; myRole: MemberRole | null;
};
export type ProjectView = {
  project: { id: string; name: string; description: string; goal: string | null; state: ProjectState; stateLabel: string; priority: string; startOn: string | null; dueOn: string | null; createdAt: string; completedAt: string | null; owner: { id: string; name: string } };
  members: MemberView[]; tasks: (TaskView & { column: BoardColumn; actions: TaskActions })[]; progress: ReturnType<typeof projectProgress>; comments: CommentView[];
  viewer: { id: string; isAdmin: boolean; isLead: boolean; isMember: boolean; invite: MemberView | null; canInvite: boolean; canAssign: boolean; canClose: boolean };
};

// ---------- reading ----------

const memberSelect = { id: true, userId: true, role: true, roleTitle: true, state: true, message: true, invitedAt: true, respondedAt: true, declineReason: true, user: { select: { id: true, name: true, employee: { select: { title: true } } } }, invitedBy: { select: { name: true } } } as const;
const taskSelect = {
  id: true, title: true, description: true, state: true, forced: true, priority: true, dueOn: true, declineReason: true, submissionNote: true, reviewNote: true,
  createdAt: true, submittedAt: true, completedAt: true, startedAt: true, estimateHours: true,
  project: { select: { id: true, name: true, state: true } }, reviewer: { select: { id: true, name: true } }, assigner: { select: { id: true, name: true } }, assignee: { select: { id: true, name: true } },
} as const;

type TaskRow = Prisma.WorkTaskGetPayload<{ select: typeof taskSelect }>;
const asTaskView = (r: TaskRow): TaskView => {
  const due = ymd(r.dueOn);
  const stateLabel = { PENDING_ACCEPT: "Waiting for an answer", ACTIVE: r.startedAt ? "In progress" : "To do", DECLINED: "Declined", SUBMITTED: "In review", DONE: "Done", CANCELLED: "Cancelled" }[r.state];
  return {
    id: r.id, title: r.title, description: r.description, state: r.state, stateLabel, forced: r.forced,
    priority: (PRIORITIES as readonly string[]).includes(r.priority) ? (r.priority as Priority) : "normal", dueOn: due, assigner: r.assigner, assignee: r.assignee,
    declineReason: r.declineReason, submissionNote: r.submissionNote, reviewNote: r.reviewNote, createdAt: r.createdAt.toISOString(),
    submittedAt: r.submittedAt?.toISOString() ?? null, completedAt: r.completedAt?.toISOString() ?? null,
    overdue: due !== null && due < todayYmd() && (r.state === "ACTIVE" || r.state === "PENDING_ACCEPT"),
    project: r.project, reviewer: r.reviewer, started: r.startedAt !== null, startedAt: r.startedAt?.toISOString() ?? null, estimateHours: r.estimateHours,
  };
};

const card = (p: { id: string; name: string; description: string; state: ProjectState; priority: string; dueOn: Date | null; owner: { id: string; name: string }; members: { userId: string; role: string; state: MemberState }[]; tasks: { state: string; dueOn: Date | null; startedAt: Date | null }[] }, me: string): ProjectCard => {
  const mine = p.members.find((m) => m.userId === me);
  return {
    id: p.id, name: p.name, description: p.description, state: p.state, stateLabel: PROJECT_STATE_LABEL[p.state], priority: p.priority, dueOn: ymd(p.dueOn), owner: p.owner,
    team: p.members.filter((m) => m.state === "ACTIVE").length, progress: projectProgress(p.tasks.map((t) => ({ state: t.state, dueOn: ymd(t.dueOn), startedAt: t.startedAt !== null })), todayYmd()),
    myState: mine?.state ?? null, myRole: mine ? (mine.role === "LEAD" ? "LEAD" : "MEMBER") : null,
  };
};
const cardSelect = { id: true, name: true, description: true, state: true, priority: true, dueOn: true, owner: { select: { id: true, name: true } }, members: { select: { userId: true, role: true, state: true } }, tasks: { select: { state: true, dueOn: true, startedAt: true } } } as const;

export type MyProjects = { requests: (ProjectCard & { invitedBy: string; message: string | null; roleTitle: string | null })[]; active: ProjectCard[]; closed: ProjectCard[] };

export async function listMyProjects(): Promise<MyProjects> {
  const me = await requireRole(...rolesFor("projects.work"));
  const rows = await db.project.findMany({ where: { members: { some: { userId: me.id, state: { in: ["INVITED", "ACTIVE"] } } } }, orderBy: [{ updatedAt: "desc" }], take: 200, select: { ...cardSelect, members: { select: { userId: true, role: true, state: true, message: true, roleTitle: true, invitedBy: { select: { name: true } } } } } });
  const out: MyProjects = { requests: [], active: [], closed: [] };
  for (const r of rows) {
    const mine = r.members.find((m) => m.userId === me.id)!;
    const c = card(r, me.id);
    if (mine.state === "INVITED") { if (r.state === "ACTIVE" || r.state === "ON_HOLD") out.requests.push({ ...c, invitedBy: mine.invitedBy.name, message: mine.message, roleTitle: mine.roleTitle }); }
    else if (r.state === "COMPLETED" || r.state === "CANCELLED") out.closed.push(c);
    else out.active.push(c);
  }
  return out;
}

/** Super Admin and HR Admin: every project. */
export async function listAllProjects(): Promise<{ projects: ProjectCard[]; people: number }> {
  const me = await requireRole(...rolesFor("projects.oversee"));
  const rows = await db.project.findMany({ orderBy: [{ updatedAt: "desc" }], take: 300, select: cardSelect });
  return { projects: rows.map((r) => card(r, me.id)), people: new Set(rows.flatMap((r) => r.members.filter((m) => m.state === "ACTIVE").map((m) => m.userId))).size };
}

/** People who can be invited: everyone who can sign in, except the viewer. */
export async function listInvitable(projectId?: string): Promise<{ id: string; name: string; title: string | null; department: string | null; inProject: MemberState | null }[]> {
  const me = await requireRole(...rolesFor("projects.work"));
  const [users, members] = await Promise.all([
    db.user.findMany({ where: { active: true, onboardingPending: false, id: { not: me.id } }, orderBy: { name: "asc" }, take: 500, select: { id: true, name: true, employee: { select: { title: true, department: { select: { name: true } } } } } }),
    projectId ? db.projectMember.findMany({ where: { projectId }, select: { userId: true, state: true } }) : [],
  ]);
  const state = new Map(members.map((m) => [m.userId, m.state]));
  return users.map((u) => ({ id: u.id, name: u.name, title: u.employee?.title ?? null, department: u.employee?.department?.name ?? null, inProject: state.get(u.id) ?? null }));
}

export async function getProject(id: string): Promise<ProjectView> {
  const me = await requireRole(...rolesFor("projects.work"));
  if (typeof id !== "string" || !id || id.length > 64) throw new ProjectError("That project was not found.");
  const row = await db.project.findUnique({ where: { id }, select: {
    id: true, name: true, description: true, goal: true, state: true, priority: true, startOn: true, dueOn: true, createdAt: true, completedAt: true, owner: { select: { id: true, name: true } },
    members: { orderBy: { invitedAt: "asc" }, select: memberSelect }, tasks: { orderBy: [{ dueOn: { sort: "asc", nulls: "last" } }, { createdAt: "asc" }], take: 400, select: taskSelect },
    comments: { orderBy: { createdAt: "asc" }, take: 300, select: { id: true, body: true, createdAt: true, author: { select: { id: true, name: true } } } },
  } });
  if (!row) throw new ProjectError("That project was not found.");
  const isAdmin = can("projects.oversee", me.role);
  const mine = row.members.find((m) => m.userId === me.id);
  const visibleToMe = mine && (mine.state === "ACTIVE" || mine.state === "INVITED");
  if (!isAdmin && !visibleToMe) throw new Forbidden("not on this project");
  const core: MemberCore[] = row.members.map((m) => ({ userId: m.userId, role: m.role === "LEAD" ? "LEAD" : "MEMBER", state: m.state }));
  const lead = isLead(core, me.id);
  const open = new Map<string, number>(), done = new Map<string, number>();
  for (const t of row.tasks) {
    if (t.state === "ACTIVE" || t.state === "PENDING_ACCEPT") open.set(t.assignee.id, (open.get(t.assignee.id) ?? 0) + 1);
    if (t.state === "DONE") done.set(t.assignee.id, (done.get(t.assignee.id) ?? 0) + 1);
  }
  const members: MemberView[] = row.members.map((m) => ({
    id: m.id, userId: m.userId, name: m.user.name, designation: m.user.employee?.title ?? null, role: m.role === "LEAD" ? "LEAD" : "MEMBER", roleTitle: m.roleTitle, state: m.state, stateLabel: MEMBER_STATE_LABEL[m.state],
    message: m.message, invitedBy: m.invitedBy.name, invitedAt: m.invitedAt.toISOString(), respondedAt: m.respondedAt?.toISOString() ?? null, declineReason: m.declineReason,
    openTasks: open.get(m.userId) ?? 0, doneTasks: done.get(m.userId) ?? 0,
  }));
  const tasks = row.tasks.map((r) => {
    const t = asTaskView(r);
    return { ...t, column: boardColumn({ state: t.state, startedAt: t.started }), actions: actionsFor(t, { id: me.id, isAdmin, isProjectLead: lead }) };
  });
  const active = row.state === "ACTIVE";
  return {
    project: { id: row.id, name: row.name, description: row.description, goal: row.goal, state: row.state, stateLabel: PROJECT_STATE_LABEL[row.state], priority: row.priority, startOn: ymd(row.startOn), dueOn: ymd(row.dueOn), createdAt: row.createdAt.toISOString(), completedAt: row.completedAt?.toISOString() ?? null, owner: row.owner },
    members, tasks, progress: projectProgress(tasks.map((t) => ({ state: t.state, dueOn: t.dueOn, startedAt: t.started })), todayYmd()),
    comments: row.comments.map((c) => ({ id: c.id, author: c.author, body: c.body, createdAt: c.createdAt.toISOString() })),
    viewer: {
      id: me.id, isAdmin, isLead: lead, isMember: mine?.state === "ACTIVE", invite: members.find((m) => m.userId === me.id && m.state === "INVITED") ?? null,
      canInvite: (lead || isAdmin) && (row.state === "ACTIVE" || row.state === "ON_HOLD"), canAssign: (mine?.state === "ACTIVE" || isAdmin) && active, canClose: (lead || isAdmin) && (row.state === "ACTIVE" || row.state === "ON_HOLD"),
    },
  };
}

// ---------- writing ----------

/** A short note in the person's inbox, from the person who acted. Best effort: a failed note never blocks the action. */
async function notify(senderId: string, recipientIds: string[], body: string): Promise<void> {
  try {
    for (const to of recipientIds) {
      const created = await db.mail.create({ data: { threadId: "pending", senderId, subject: "Message", body: body.slice(0, 2000), recipients: { create: [{ userId: to, kind: "TO" as const }] } }, select: { id: true } });
      await db.mail.update({ where: { id: created.id }, data: { threadId: created.id } });
    }
  } catch { /* the request itself is saved; the note is a courtesy */ }
}

function cleanInvitees(raw: unknown, selfId: string): Invitee[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>(), out: Invitee[] = [];
  for (const x of raw) {
    const r = x as { userId?: unknown; roleTitle?: unknown };
    if (typeof r?.userId !== "string" || !r.userId || r.userId === selfId || seen.has(r.userId)) continue;
    seen.add(r.userId);
    out.push({ userId: r.userId, roleTitle: typeof r.roleTitle === "string" && r.roleTitle.trim() ? r.roleTitle.trim().slice(0, ROLE_TITLE_MAX) : undefined });
  }
  if (out.length > 40) throw new ProjectError("Invite at most 40 people at once.");
  return out;
}

async function requireInvitable(ids: string[]): Promise<void> {
  if (!ids.length) return;
  const found = await db.user.count({ where: { id: { in: ids }, active: true, onboardingPending: false } });
  if (found !== ids.length) throw new ProjectError("One of the people you chose is not available.");
}

export async function createProject(raw: { name?: unknown; description?: unknown; goal?: unknown; priority?: unknown; startOn?: unknown; dueOn?: unknown; invitees?: unknown; message?: unknown }): Promise<{ id: string }> {
  const me = await requireRole(...rolesFor("projects.work"));
  const checked = checkProject(raw);
  if (!checked.ok) throw new ProjectError(checked.error);
  const invitees = cleanInvitees(raw.invitees, me.id);
  await requireInvitable(invitees.map((i) => i.userId));
  const message = typeof raw.message === "string" ? raw.message.trim().slice(0, TEXT_MAX) || null : null;
  const v = checked.value;
  const now = new Date();
  const project = await db.project.create({
    data: {
      name: v.name, description: v.description, goal: v.goal, priority: v.priority, ownerId: me.id,
      startOn: v.startOn ? new Date(`${v.startOn}T00:00:00Z`) : null, dueOn: v.dueOn ? new Date(`${v.dueOn}T00:00:00Z`) : null,
      members: { create: [
        { userId: me.id, role: "LEAD", state: "ACTIVE", invitedById: me.id, respondedAt: now },
        ...invitees.map((i) => ({ userId: i.userId, role: "MEMBER", state: "INVITED" as const, roleTitle: i.roleTitle ?? null, message, invitedById: me.id })),
      ] },
    },
    select: { id: true },
  });
  await emit(me.id, "project.created", "Project", project.id, { invited: invitees.length });
  if (invitees.length) {
    await emit(me.id, "project.invited", "Project", project.id, { count: invitees.length });
    await notify(me.id, invitees.map((i) => i.userId), `I would like you on a new project: "${v.name}". Open Projects to read it and accept or decline.${message ? `\n\n${message}` : ""}`);
  }
  return { id: project.id };
}

async function standing(me: SessionUser, projectId: string) {
  const row = await db.project.findUnique({ where: { id: projectId }, select: { id: true, name: true, state: true, ownerId: true, members: { select: { id: true, userId: true, role: true, state: true } } } });
  if (!row) throw new ProjectError("That project was not found.");
  const members: MemberCore[] = row.members.map((m) => ({ userId: m.userId, role: m.role === "LEAD" ? "LEAD" : "MEMBER", state: m.state }));
  return { row, members, isAdmin: can("projects.oversee", me.role), lead: isLead(members, me.id) };
}

export async function inviteMembers(projectId: string, rawInvitees: unknown, rawMessage?: unknown): Promise<{ invited: number }> {
  const me = await requireRole(...rolesFor("projects.work"));
  const { row, members, isAdmin } = await standing(me, projectId);
  const invitees = cleanInvitees(rawInvitees, "");
  if (!invitees.length) throw new ProjectError("Choose who to invite.");
  const message = typeof rawMessage === "string" ? rawMessage.trim().slice(0, TEXT_MAX) || null : null;
  await requireInvitable(invitees.map((i) => i.userId));
  for (const i of invitees) {
    const c = canInvite({ projectState: row.state, members, inviteeId: i.userId, actorId: me.id, actorIsAdmin: isAdmin });
    if (!c.ok) throw new ProjectError(c.error);
  }
  try {
    for (const i of invitees) {
      const existing = members.find((m) => m.userId === i.userId);
      if (existing) await db.projectMember.update({ where: { projectId_userId: { projectId, userId: i.userId } }, data: { state: "INVITED", role: "MEMBER", roleTitle: i.roleTitle ?? null, message, invitedById: me.id, invitedAt: new Date(), respondedAt: null, declineReason: null } });
      else await db.projectMember.create({ data: { projectId, userId: i.userId, role: "MEMBER", state: "INVITED", roleTitle: i.roleTitle ?? null, message, invitedById: me.id } });
    }
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") throw new ProjectError("Someone just invited one of them. Reload and try again.");
    throw e;
  }
  await emit(me.id, "project.invited", "Project", projectId, { count: invitees.length });
  await notify(me.id, invitees.map((i) => i.userId), `I would like you on the project "${row.name}". Open Projects to read it and accept or decline.${message ? `\n\n${message}` : ""}`);
  return { invited: invitees.length };
}

export async function answerInvite(projectId: string, action: "accept" | "decline", reason = ""): Promise<void> {
  const me = await requireRole(...rolesFor("projects.work"));
  const m = await db.projectMember.findUnique({ where: { projectId_userId: { projectId, userId: me.id } }, select: { id: true, userId: true, role: true, state: true, invitedById: true, project: { select: { name: true, state: true } } } });
  if (!m) throw new ProjectError("There is no request for you on this project.");
  if (m.project.state !== "ACTIVE" && m.project.state !== "ON_HOLD") throw new ProjectError("This project is closed.");
  const r = respondToInvite({ userId: m.userId, role: m.role === "LEAD" ? "LEAD" : "MEMBER", state: m.state }, me.id, action, reason);
  if (!r.ok) throw new ProjectError(r.error);
  // The state is part of the filter, so a double click cannot answer twice.
  const done = await db.projectMember.updateMany({ where: { id: m.id, state: "INVITED" }, data: { state: r.state, respondedAt: new Date(), ...(r.state === "DECLINED" ? { declineReason: r.reason } : {}) } });
  if (!done.count) throw new ProjectError("This request has already been answered.");
  await emit(me.id, "project.responded", "Project", projectId, { action });
  await notify(me.id, [m.invitedById], r.state === "ACTIVE" ? `I accepted and joined "${m.project.name}".` : `I cannot join "${m.project.name}": ${r.reason}`);
}

/** Leaving (yourself) or removing someone (a lead or admin). Open tasks of a removed person go back to the project's owner. */
export async function removeMember(projectId: string, userId: string): Promise<{ left: boolean }> {
  const me = await requireRole(...rolesFor("projects.work"));
  const { row, members, isAdmin, lead } = await standing(me, projectId);
  const target = members.find((m) => m.userId === userId);
  if (!target) throw new ProjectError("They are not on this project.");
  const openTasks = await db.workTask.count({ where: { projectId, assigneeId: userId, state: { in: ["ACTIVE", "PENDING_ACCEPT"] } } });
  const r = memberExit({ member: target, ownerId: row.ownerId, actorId: me.id, actorIsLead: lead, actorIsAdmin: isAdmin, openTasks });
  if (!r.ok) throw new ProjectError(r.error);
  const done = await db.projectMember.updateMany({ where: { projectId, userId, state: "ACTIVE" }, data: { state: r.state, respondedAt: new Date() } });
  if (!done.count) throw new ProjectError("They are no longer on the team. Reload and check.");
  if (r.state === "REMOVED") {
    await db.workTask.updateMany({ where: { projectId, assigneeId: userId, state: { in: ["ACTIVE", "PENDING_ACCEPT"] } }, data: { assigneeId: row.ownerId, state: "ACTIVE", forced: true } });
    await notify(me.id, [userId], `You were taken off the project "${row.name}".`);
  }
  await emit(me.id, "project.member_removed", "Project", projectId, { userId, state: r.state });
  return { left: r.state === "LEFT" };
}

export async function changeProjectState(projectId: string, action: "hold" | "resume" | "complete" | "cancel"): Promise<void> {
  const me = await requireRole(...rolesFor("projects.work"));
  const { row, isAdmin, lead } = await standing(me, projectId);
  if (!lead && !isAdmin) throw new ProjectError("Only a project lead can do that.");
  const open = await db.workTask.count({ where: { projectId, state: { in: ["PENDING_ACCEPT", "ACTIVE", "SUBMITTED"] } } });
  const r = setProjectState(row.state, action, { open });
  if (!r.ok) throw new ProjectError(r.error);
  const done = await db.project.updateMany({ where: { id: projectId, state: row.state }, data: { state: r.state, completedAt: r.state === "COMPLETED" ? new Date() : null } });
  if (!done.count) throw new ProjectError("Someone just changed this project. Reload and try again.");
  if (r.state === "CANCELLED") await db.workTask.updateMany({ where: { projectId, state: { in: ["PENDING_ACCEPT", "ACTIVE", "SUBMITTED"] } }, data: { state: "CANCELLED" } });
  await emit(me.id, "project.updated", "Project", projectId, { action });
}

export type NewProjectTask = { title?: unknown; description?: unknown; assigneeId?: unknown; reviewerId?: unknown; dueOn?: unknown; priority?: unknown; estimateHours?: unknown };

/** A lead (or admin) gives a task to a teammate; a teammate can add one for themselves. It starts as "To do": joining the project was the acceptance. */
export async function createProjectTask(projectId: string, raw: NewProjectTask): Promise<{ id: string }> {
  const me = await requireRole(...rolesFor("projects.work"));
  const { row, members, isAdmin, lead } = await standing(me, projectId);
  const mineActive = members.some((m) => m.userId === me.id && m.state === "ACTIVE");
  if (!mineActive && !isAdmin) throw new ProjectError("Only people on the team can add tasks.");
  if (row.state !== "ACTIVE") throw new ProjectError("This project is not active, so no tasks can be added.");
  const title = typeof raw.title === "string" ? raw.title.trim() : "", description = typeof raw.description === "string" ? raw.description.trim() : "";
  if (title.length < 3) throw new ProjectError("Give the task a title of at least 3 characters.");
  if (title.length > TITLE_MAX) throw new ProjectError(`Keep the title under ${TITLE_MAX} characters.`);
  if (description.length < 5) throw new ProjectError("Describe what needs to be done.");
  if (description.length > TASK_TEXT_MAX) throw new ProjectError(`Keep the description under ${TASK_TEXT_MAX} characters.`);
  const assigneeId = typeof raw.assigneeId === "string" && raw.assigneeId ? raw.assigneeId : me.id;
  if (!members.some((m) => m.userId === assigneeId && m.state === "ACTIVE")) throw new ProjectError("You can only give tasks to people on the team.");
  if (assigneeId !== me.id && !lead && !isAdmin) throw new ProjectError("Only a project lead can give a task to someone else. You can add one for yourself.");
  // Who approves: the person asked for, else the one who set it (or the owner when they would be approving their own work).
  const wanted = typeof raw.reviewerId === "string" && raw.reviewerId ? raw.reviewerId : null;
  const reviewerId = wanted ?? (assigneeId !== me.id ? me.id : row.ownerId);
  if (!members.some((m) => m.userId === reviewerId && m.state === "ACTIVE") && !(isAdmin && reviewerId === me.id)) throw new ProjectError("The reviewer must be on the team.");
  const priority = (PRIORITIES as readonly string[]).includes(raw.priority as string) ? (raw.priority as Priority) : "normal";
  let dueOn: Date | null = null;
  if (typeof raw.dueOn === "string" && raw.dueOn) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(raw.dueOn) || Number.isNaN(Date.parse(raw.dueOn))) throw new ProjectError("Use a valid due date.");
    dueOn = new Date(`${raw.dueOn}T00:00:00Z`);
  }
  let estimateHours: number | null = null;
  if (raw.estimateHours !== undefined && raw.estimateHours !== null && raw.estimateHours !== "") {
    const n = Number(raw.estimateHours);
    if (!Number.isFinite(n) || n <= 0 || n > 1000) throw new ProjectError("Give the time estimate in hours, between 1 and 1,000.");
    estimateHours = Math.round(n * 2) / 2;
  }
  const task = await db.workTask.create({ data: { title, description, assignerId: me.id, assigneeId, reviewerId, projectId, priority, dueOn, estimateHours, state: "ACTIVE", forced: assigneeId !== me.id, respondedAt: new Date() }, select: { id: true } });
  await emit(me.id, "task.assigned", "WorkTask", task.id, { projectId, forced: assigneeId !== me.id });
  if (assigneeId !== me.id) await notify(me.id, [assigneeId], `I gave you a task on "${row.name}": ${title}.`);
  return { id: task.id };
}

// ---------- comments ----------

export async function addComment(target: { projectId?: string; taskId?: string }, rawBody: unknown): Promise<void> {
  const me = await requireRole(...rolesFor("projects.work"));
  const body = typeof rawBody === "string" ? rawBody.replace(/\r\n/g, "\n").trim() : "";
  if (body.length < 1) throw new ProjectError("Write a comment first.");
  if (body.length > 2000) throw new ProjectError("Keep a comment under 2,000 characters.");
  const isAdmin = can("projects.oversee", me.role);
  const taskId: string | null = target.taskId ?? null;
  let projectId: string | null = target.projectId ?? null;
  if (taskId) {
    const t = await db.workTask.findUnique({ where: { id: taskId }, select: { assignerId: true, assigneeId: true, reviewerId: true, projectId: true } });
    if (!t) throw new ProjectError("That task was not found.");
    const mem = t.projectId ? await db.projectMember.findUnique({ where: { projectId_userId: { projectId: t.projectId, userId: me.id } }, select: { state: true } }) : null;
    if (!isAdmin && ![t.assignerId, t.assigneeId, t.reviewerId].includes(me.id) && mem?.state !== "ACTIVE") throw new Forbidden("not your task");
    projectId = null; // a task's comments belong to the task
  } else if (projectId) {
    const mem = await db.projectMember.findUnique({ where: { projectId_userId: { projectId, userId: me.id } }, select: { state: true } });
    if (!isAdmin && mem?.state !== "ACTIVE") throw new Forbidden("not on this project");
    if (!(await db.project.count({ where: { id: projectId } }))) throw new ProjectError("That project was not found.");
  } else throw new ProjectError("There is nothing to comment on.");
  const recent = await db.workComment.count({ where: { authorId: me.id, createdAt: { gte: new Date(Date.now() - 60_000) } } });
  if (recent >= 20) throw new ProjectError("You are commenting very fast. Wait a moment.");
  const c = await db.workComment.create({ data: { authorId: me.id, projectId, taskId, body }, select: { id: true } });
  await emit(me.id, "comment.added", taskId ? "WorkTask" : "Project", (taskId ?? projectId)!, { commentId: c.id });
}

export async function listTaskComments(taskId: string): Promise<CommentView[]> {
  const me = await requireRole(...rolesFor("projects.work"));
  const t = await db.workTask.findUnique({ where: { id: taskId }, select: { assignerId: true, assigneeId: true, reviewerId: true, projectId: true } });
  if (!t) return [];
  const mem = t.projectId ? await db.projectMember.findUnique({ where: { projectId_userId: { projectId: t.projectId, userId: me.id } }, select: { state: true } }) : null;
  if (!can("projects.oversee", me.role) && ![t.assignerId, t.assigneeId, t.reviewerId].includes(me.id) && mem?.state !== "ACTIVE") throw new Forbidden("not your task");
  const rows = await db.workComment.findMany({ where: { taskId }, orderBy: { createdAt: "asc" }, take: 200, select: { id: true, body: true, createdAt: true, author: { select: { id: true, name: true } } } });
  return rows.map((c) => ({ id: c.id, author: c.author, body: c.body, createdAt: c.createdAt.toISOString() }));
}

/** For the sidebar badge: project requests waiting for this person's answer. Never throws. */
export async function projectRequestsCount(userId: string): Promise<number> {
  try { return await db.projectMember.count({ where: { userId, state: "INVITED", project: { state: { in: ["ACTIVE", "ON_HOLD"] } } } }); } catch { return 0; }
}
