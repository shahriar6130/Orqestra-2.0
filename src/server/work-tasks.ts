// Issue #55: tasks between people. Anyone signed in can assign a task to a colleague; the colleague
// accepts or declines, unless a manager or admin forces it. The assignee submits work, the sender reviews.
// Super Admin and HR Admin can see every task (monitoring) and act as reviewer.
import { can, rolesFor } from "@/lib/roles";
import { PRIORITIES, STATE_LABEL, summariseTasks, startState, TEXT_MAX, TITLE_MAX, transition, type Priority, type TaskAction, type TaskState, type TaskStats } from "@/lib/work-tasks";
import { todayIn } from "@/lib/format";
import { db } from "@/server/db";
import { emit, type EventVerb } from "@/server/events";
import { Forbidden, requireRole } from "@/server/guard";

export class TaskError extends Error {}

export type TaskView = {
  id: string; title: string; description: string; state: TaskState; stateLabel: string; forced: boolean; priority: Priority; dueOn: string | null;
  assigner: { id: string; name: string }; assignee: { id: string; name: string };
  declineReason: string | null; submissionNote: string | null; reviewNote: string | null;
  createdAt: string; submittedAt: string | null; completedAt: string | null; overdue: boolean;
  project: { id: string; name: string; state: string } | null; reviewer: { id: string; name: string } | null; started: boolean; startedAt: string | null; estimateHours: number | null;
};
export type TaskActions = { accept: boolean; decline: boolean; start: boolean; submit: boolean; approve: boolean; changes: boolean; cancel: boolean };

const select = {
  id: true, title: true, description: true, state: true, forced: true, priority: true, dueOn: true, declineReason: true, submissionNote: true, reviewNote: true,
  createdAt: true, submittedAt: true, completedAt: true, startedAt: true, estimateHours: true,
  project: { select: { id: true, name: true, state: true } }, reviewer: { select: { id: true, name: true } },
  assigner: { select: { id: true, name: true } }, assignee: { select: { id: true, name: true } },
} as const;

const ymd = (d: Date) => d.toISOString().slice(0, 10);
const todayYmd = () => todayIn(); // the organisation is in Dhaka: a task due today is not late until Dhaka midnight

function view(r: { id: string; title: string; description: string; state: TaskState; forced: boolean; priority: string; dueOn: Date | null; declineReason: string | null; submissionNote: string | null; reviewNote: string | null; createdAt: Date; submittedAt: Date | null; completedAt: Date | null; startedAt: Date | null; estimateHours: number | null; project: { id: string; name: string; state: string } | null; reviewer: { id: string; name: string } | null; assigner: { id: string; name: string }; assignee: { id: string; name: string } }): TaskView {
  const due = r.dueOn ? ymd(r.dueOn) : null;
  return {
    id: r.id, title: r.title, description: r.description, state: r.state, stateLabel: STATE_LABEL[r.state], forced: r.forced,
    priority: (PRIORITIES as readonly string[]).includes(r.priority) ? (r.priority as Priority) : "normal", dueOn: due, assigner: r.assigner, assignee: r.assignee,
    declineReason: r.declineReason, submissionNote: r.submissionNote, reviewNote: r.reviewNote, createdAt: r.createdAt.toISOString(),
    submittedAt: r.submittedAt?.toISOString() ?? null, completedAt: r.completedAt?.toISOString() ?? null,
    overdue: due !== null && due < todayYmd() && (r.state === "ACTIVE" || r.state === "PENDING_ACCEPT"),
    project: r.project, reviewer: r.reviewer, started: r.startedAt !== null, startedAt: r.startedAt?.toISOString() ?? null, estimateHours: r.estimateHours,
  };
}

/** True when `assignerUserId` is an admin or the assignee's manager: they may force a task. */
async function mayForce(assigner: { id: string; role: string }, assigneeUserId: string): Promise<boolean> {
  if (can("tasks.monitor", assigner.role as never)) return true;
  const row = await db.employee.findUnique({ where: { userId: assigneeUserId }, select: { manager: { select: { userId: true } } } });
  return row?.manager?.userId === assigner.id;
}

export async function listAssignable(): Promise<{ id: string; name: string; title: string | null }[]> {
  const me = await requireRole(...rolesFor("tasks.work"));
  const users = await db.user.findMany({ where: { active: true, onboardingPending: false, id: { not: me.id } }, orderBy: { name: "asc" }, take: 500, select: { id: true, name: true, employee: { select: { title: true } } } });
  return users.map((u) => ({ id: u.id, name: u.name, title: u.employee?.title ?? null }));
}

export type NewTask = { title: unknown; description: unknown; assigneeId: unknown; dueOn?: unknown; priority?: unknown; force?: unknown };

export async function createTask(raw: NewTask): Promise<{ id: string; forced: boolean; state: TaskState }> {
  const me = await requireRole(...rolesFor("tasks.work"));
  const title = typeof raw.title === "string" ? raw.title.trim() : "";
  const description = typeof raw.description === "string" ? raw.description.trim() : "";
  if (title.length < 3) throw new TaskError("Give the task a title of at least 3 characters.");
  if (title.length > TITLE_MAX) throw new TaskError(`Keep the title under ${TITLE_MAX} characters.`);
  if (description.length < 5) throw new TaskError("Describe what needs to be done.");
  if (description.length > TEXT_MAX) throw new TaskError(`Keep the description under ${TEXT_MAX} characters.`);
  const assigneeId = typeof raw.assigneeId === "string" ? raw.assigneeId : "";
  const assignee = assigneeId ? await db.user.findFirst({ where: { id: assigneeId, active: true, onboardingPending: false }, select: { id: true } }) : null;
  if (!assignee) throw new TaskError("Choose who the task is for.");
  const priority = (PRIORITIES as readonly string[]).includes(raw.priority as string) ? (raw.priority as Priority) : "normal";
  let dueOn: Date | null = null;
  if (typeof raw.dueOn === "string" && raw.dueOn) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(raw.dueOn) || Number.isNaN(Date.parse(raw.dueOn))) throw new TaskError("Use a valid due date.");
    dueOn = new Date(`${raw.dueOn}T00:00:00Z`);
  }
  const start = startState(me.id, assignee.id, raw.force === true || raw.force === "on", me.id === assignee.id ? false : await mayForce(me, assignee.id));
  const row = await db.workTask.create({ data: { title, description, assignerId: me.id, assigneeId: assignee.id, priority, dueOn, state: start.state, forced: start.forced, ...(start.state === "ACTIVE" ? { respondedAt: new Date() } : {}) }, select: { id: true } });
  await emit(me.id, "task.assigned", "WorkTask", row.id, { forced: start.forced });
  return { id: row.id, ...start };
}

async function load(id: string) {
  const row = await db.workTask.findUnique({ where: { id }, select });
  if (!row) throw new TaskError("That task was not found.");
  return row;
}

/** What the signed-in person may do with a task right now. */
export function actionsFor(task: Pick<TaskView, "state" | "assigner" | "assignee" | "forced"> & Partial<Pick<TaskView, "project" | "reviewer" | "started">>, actor: { id: string; isAdmin: boolean; isProjectLead?: boolean }): TaskActions {
  const core = { state: task.state, assignerId: task.assigner.id, assigneeId: task.assignee.id, forced: task.forced, projectId: task.project?.id ?? null, reviewerId: task.reviewer?.id ?? null, startedAt: task.started === true };
  const can = (a: TaskAction) => transition(core, actor, a, { note: "xxx" }).ok;
  const open = !task.project || task.project.state === "ACTIVE"; // a project that is on hold or closed takes no new work
  return { accept: can("accept"), decline: can("decline") && !task.forced, start: can("start") && open, submit: can("submit") && open, approve: can("approve"), changes: can("changes"), cancel: can("cancel") };
}

/** The viewer's standing in the task's project: on the team at all, and leading it. Both false for a plain task. */
async function projectStanding(projectId: string | null, userId: string): Promise<{ member: boolean; lead: boolean }> {
  if (!projectId) return { member: false, lead: false };
  const m = await db.projectMember.findUnique({ where: { projectId_userId: { projectId, userId } }, select: { state: true, role: true } });
  return { member: m?.state === "ACTIVE", lead: m?.state === "ACTIVE" && m.role === "LEAD" };
}

export async function getTask(id: string): Promise<{ task: TaskView; actions: TaskActions; viewerId: string; standing: { isAdmin: boolean; member: boolean; lead: boolean } }> {
  const me = await requireRole(...rolesFor("tasks.work"));
  const row = await load(id);
  const isAdmin = can("tasks.monitor", me.role);
  const standing = await projectStanding(row.project?.id ?? null, me.id);
  if (!isAdmin && row.assigner.id !== me.id && row.assignee.id !== me.id && row.reviewer?.id !== me.id && !standing.member) throw new Forbidden("not your task");
  const task = view(row);
  return { task, actions: actionsFor(task, { id: me.id, isAdmin, isProjectLead: standing.lead }), viewerId: me.id, standing: { isAdmin, ...standing } };
}

const VERB: Record<TaskAction, EventVerb> = { accept: "task.responded", decline: "task.responded", start: "task.started", submit: "task.submitted", approve: "task.reviewed", changes: "task.reviewed", cancel: "task.reviewed" };

export async function actOnTask(id: string, action: TaskAction, note = ""): Promise<void> {
  const me = await requireRole(...rolesFor("tasks.work"));
  const row = await load(id);
  const isAdmin = can("tasks.monitor", me.role);
  const standing = await projectStanding(row.project?.id ?? null, me.id);
  const core = { state: row.state as TaskState, assignerId: row.assigner.id, assigneeId: row.assignee.id, forced: row.forced, projectId: row.project?.id ?? null, reviewerId: row.reviewer?.id ?? null, startedAt: row.startedAt !== null };
  if (action === "decline" && row.forced) throw new TaskError("A task your manager assigned directly cannot be declined. Talk to them if it is a problem.");
  if (row.project && row.project.state !== "ACTIVE" && (action === "start" || action === "submit")) throw new TaskError("This project is not active, so no new work is taken on it.");
  const t = transition(core, { id: me.id, isAdmin, isProjectLead: standing.lead }, action, { note });
  if (!t.ok) throw new TaskError(t.error);
  const now = new Date();
  // The state is part of the filter, so two people acting at once cannot both succeed.
  const done = await db.workTask.updateMany({
    where: { id, state: row.state },
    data: { state: t.state, ...(t.sets.respondedAt ? { respondedAt: now } : {}), ...(t.sets.submittedAt ? { submittedAt: now } : {}), ...(t.sets.startedAt ? { startedAt: now } : {}), ...(t.sets.completedAt ? { completedAt: now } : {}),
      ...(t.sets.declineReason !== undefined ? { declineReason: t.sets.declineReason } : {}), ...(t.sets.submissionNote !== undefined ? { submissionNote: t.sets.submissionNote } : {}), ...(t.sets.reviewNote !== undefined ? { reviewNote: t.sets.reviewNote } : {}) },
  });
  if (!done.count) throw new TaskError("Someone just changed this task. Reload and try again.");
  await emit(me.id, VERB[action], "WorkTask", id, { action });
}

export type MyTasks = { toAnswer: TaskView[]; active: TaskView[]; inReview: TaskView[]; sentWaiting: TaskView[]; sentToReview: TaskView[]; recentDone: TaskView[]; stats: TaskStats };

export async function listMyTasks(): Promise<MyTasks> {
  const me = await requireRole(...rolesFor("tasks.work"));
  const [mine, sent] = await Promise.all([
    db.workTask.findMany({ where: { assigneeId: me.id }, orderBy: [{ dueOn: { sort: "asc", nulls: "last" } }, { createdAt: "desc" }], take: 300, select }),
    db.workTask.findMany({ where: { OR: [{ assignerId: me.id }, { reviewerId: me.id }], assigneeId: { not: me.id }, state: { in: ["PENDING_ACCEPT", "ACTIVE", "SUBMITTED", "DECLINED"] } }, orderBy: { createdAt: "desc" }, take: 100, select }),
  ]);
  const m = mine.map(view); const s = sent.map(view);
  return {
    toAnswer: m.filter((t) => t.state === "PENDING_ACCEPT"), active: m.filter((t) => t.state === "ACTIVE"), inReview: m.filter((t) => t.state === "SUBMITTED"),
    sentWaiting: s.filter((t) => t.state === "PENDING_ACCEPT" || t.state === "ACTIVE" || t.state === "DECLINED" || (t.state === "SUBMITTED" && t.reviewer !== null && t.reviewer.id !== me.id)),
    sentToReview: s.filter((t) => t.state === "SUBMITTED" && (t.reviewer === null || t.reviewer.id === me.id)),
    recentDone: m.filter((t) => t.state === "DONE").sort((a, b) => (b.completedAt ?? "").localeCompare(a.completedAt ?? "")).slice(0, 8),
    stats: summariseTasks(m.map((t) => ({ id: t.id, state: t.state, assigneeId: t.assignee.id, assigneeName: t.assignee.name, dueOn: t.dueOn, completedAt: t.completedAt, priority: t.priority })), todayYmd()),
  };
}

/** Super Admin and HR Admin: every task, with numbers per person. */
export async function listAllTasks(filter: { state?: string; person?: string } = {}): Promise<{ tasks: TaskView[]; stats: TaskStats; people: { id: string; name: string }[] }> {
  await requireRole(...rolesFor("tasks.monitor"));
  const rows = await db.workTask.findMany({ orderBy: [{ updatedAt: "desc" }], take: 500, select });
  const all = rows.map(view);
  const stats = summariseTasks(all.map((t) => ({ id: t.id, state: t.state, assigneeId: t.assignee.id, assigneeName: t.assignee.name, dueOn: t.dueOn, completedAt: t.completedAt, priority: t.priority })), todayYmd());
  const people = [...new Map(all.map((t) => [t.assignee.id, t.assignee])).values()].sort((a, b) => a.name.localeCompare(b.name));
  const tasks = all.filter((t) => (!filter.state || t.state === filter.state || (filter.state === "OVERDUE" && t.overdue)) && (!filter.person || t.assignee.id === filter.person));
  return { tasks, stats, people };
}

/** For the sidebar badge: tasks waiting on this person (to answer, or to review). Never throws. */
export async function tasksWaitingCount(userId: string): Promise<number> {
  try {
    return await db.workTask.count({ where: { OR: [{ assigneeId: userId, state: "PENDING_ACCEPT" }, { assignerId: userId, assigneeId: { not: userId }, reviewerId: null, state: "SUBMITTED" }, { reviewerId: userId, assigneeId: { not: userId }, state: "SUBMITTED" }] } });
  } catch { return 0; }
}
