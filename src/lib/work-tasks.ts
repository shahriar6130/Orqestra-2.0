// Issue #55: tasks between people. Pure code: the rules for who may do what, and the numbers for dashboards.
//
//  assign ──▶ PENDING_ACCEPT ──accept──▶ ACTIVE ──submit──▶ SUBMITTED ──approve──▶ DONE
//                │  decline (reason)        ▲  └────────────────────── changes (reason) ┘
//                ▼
//             DECLINED       A manager or admin can "force" a task: it starts ACTIVE, no acceptance needed.
//             Your own to-do starts ACTIVE and goes straight to DONE when you submit it. Cancel: assigner or admin.
//  A project task has no acceptance step (the person already joined the project): it starts ACTIVE as "To do",
//  the assignee presses Start ("In progress"), submits it, and the named reviewer, the project lead or an admin approves it.
export type TaskState = "PENDING_ACCEPT" | "ACTIVE" | "DECLINED" | "SUBMITTED" | "DONE" | "CANCELLED";
export const PRIORITIES = ["low", "normal", "high"] as const;
export type Priority = (typeof PRIORITIES)[number];

export const TITLE_MAX = 140;
export const TEXT_MAX = 4000;

export type TaskCore = { state: TaskState; assignerId: string; assigneeId: string; forced: boolean; projectId?: string | null; reviewerId?: string | null; startedAt?: boolean };
export type TaskActor = { id: string; isAdmin: boolean; isProjectLead?: boolean };
export type TaskAction = "accept" | "decline" | "start" | "submit" | "approve" | "changes" | "cancel";

export type Transition = { ok: true; state: TaskState; sets: { respondedAt?: true; completedAt?: true; submittedAt?: true; startedAt?: true; declineReason?: string; submissionNote?: string; reviewNote?: string } } | { ok: false; error: string };

const no = (error: string): Transition => ({ ok: false, error });
const text = (v: string | undefined, min: number) => (v ?? "").trim().slice(0, TEXT_MAX).length >= min ? (v ?? "").trim().slice(0, TEXT_MAX) : null;

/** The new task's starting state. Forcing is only honoured for someone allowed to (an admin or the assignee's manager). */
export function startState(assignerId: string, assigneeId: string, wantsForce: boolean, mayForce: boolean): { state: TaskState; forced: boolean } {
  if (assignerId === assigneeId) return { state: "ACTIVE", forced: false };
  if (wantsForce && mayForce) return { state: "ACTIVE", forced: true };
  return { state: "PENDING_ACCEPT", forced: false };
}

export function transition(task: TaskCore, actor: TaskActor, action: TaskAction, input: { note?: string } = {}): Transition {
  const isAssignee = actor.id === task.assigneeId;
  const isAssigner = actor.id === task.assignerId;
  // With a named reviewer the sender has no say, unless they lead the project; without one the sender reviews, as before.
  const reviewer = task.reviewerId ? actor.id === task.reviewerId || actor.isAdmin || actor.isProjectLead === true : isAssigner || actor.isAdmin;
  const own = task.reviewerId ? task.reviewerId === task.assigneeId : task.assignerId === task.assigneeId;
  switch (action) {
    case "accept":
      if (!isAssignee) return no("Only the person it is assigned to can accept it.");
      if (task.state !== "PENDING_ACCEPT") return no("This task is not waiting for an answer.");
      return { ok: true, state: "ACTIVE", sets: { respondedAt: true } };
    case "decline": {
      if (!isAssignee) return no("Only the person it is assigned to can decline it.");
      if (task.state !== "PENDING_ACCEPT") return no("This task is not waiting for an answer.");
      const reason = text(input.note, 3);
      if (!reason) return no("Say why you are declining, so the sender can reassign it.");
      return { ok: true, state: "DECLINED", sets: { respondedAt: true, declineReason: reason } };
    }
    case "start":
      if (!task.projectId) return no("Only project tasks have a start step.");
      if (!isAssignee) return no("Only the person doing the task can start it.");
      if (task.state !== "ACTIVE") return no("Only an open task can be started.");
      if (task.startedAt) return no("You already started this task.");
      return { ok: true, state: "ACTIVE", sets: { startedAt: true } };
    case "submit": {
      if (!isAssignee) return no("Only the person doing the task can submit it.");
      if (task.state !== "ACTIVE") return no("Only an accepted task can be submitted.");
      const note = text(input.note, 3);
      if (!note) return no("Describe what you did, so it can be reviewed.");
      return own ? { ok: true, state: "DONE", sets: { submittedAt: true, completedAt: true, submissionNote: note } } : { ok: true, state: "SUBMITTED", sets: { submittedAt: true, submissionNote: note } };
    }
    case "approve":
      if (!reviewer) return no("Only the sender or an admin can approve it.");
      if (task.state !== "SUBMITTED") return no("There is no submission to approve.");
      return { ok: true, state: "DONE", sets: { completedAt: true, ...(text(input.note, 1) ? { reviewNote: text(input.note, 1)! } : {}) } };
    case "changes": {
      if (!reviewer) return no("Only the sender or an admin can ask for changes.");
      if (task.state !== "SUBMITTED") return no("There is no submission to review.");
      const note = text(input.note, 3);
      if (!note) return no("Say what needs to change.");
      return { ok: true, state: "ACTIVE", sets: { reviewNote: note } };
    }
    case "cancel":
      if (!reviewer) return no("Only the sender or an admin can cancel it.");
      if (task.state !== "PENDING_ACCEPT" && task.state !== "ACTIVE") return no("This task can no longer be cancelled.");
      return { ok: true, state: "CANCELLED", sets: {} };
  }
}

export const STATE_LABEL: Record<TaskState, string> = { PENDING_ACCEPT: "Waiting for an answer", ACTIVE: "In progress", DECLINED: "Declined", SUBMITTED: "Waiting for review", DONE: "Done", CANCELLED: "Cancelled" };

// ---------- numbers ----------

export type TaskFact = { id: string; state: TaskState; assigneeId: string; assigneeName: string; dueOn: string | null; completedAt: string | null; priority: Priority };
export type TaskStats = {
  toAnswer: number; active: number; awaitingReview: number; overdue: number; dueThisWeek: number; doneThisMonth: number; onTimeRate: number | null;
  byPerson: { id: string; name: string; open: number; overdue: number; done: number }[];
};

const open = (s: TaskState) => s === "PENDING_ACCEPT" || s === "ACTIVE" || s === "SUBMITTED";

export function summariseTasks(tasks: TaskFact[], today: string): TaskStats {
  const weekEnd = new Date(Date.parse(`${today}T00:00:00Z`) + 6 * 86_400_000).toISOString().slice(0, 10);
  const month = today.slice(0, 7);
  const overdue = (t: TaskFact) => (t.state === "ACTIVE" || t.state === "PENDING_ACCEPT") && t.dueOn !== null && t.dueOn < today;
  const done = tasks.filter((t) => t.state === "DONE");
  const withDue = done.filter((t) => t.dueOn && t.completedAt);
  const people = new Map<string, { id: string; name: string; open: number; overdue: number; done: number }>();
  for (const t of tasks) {
    const p = people.get(t.assigneeId) ?? people.set(t.assigneeId, { id: t.assigneeId, name: t.assigneeName, open: 0, overdue: 0, done: 0 }).get(t.assigneeId)!;
    if (open(t.state)) p.open += 1;
    if (overdue(t)) p.overdue += 1;
    if (t.state === "DONE") p.done += 1;
  }
  return {
    toAnswer: tasks.filter((t) => t.state === "PENDING_ACCEPT").length,
    active: tasks.filter((t) => t.state === "ACTIVE").length,
    awaitingReview: tasks.filter((t) => t.state === "SUBMITTED").length,
    overdue: tasks.filter(overdue).length,
    dueThisWeek: tasks.filter((t) => (t.state === "ACTIVE" || t.state === "PENDING_ACCEPT") && t.dueOn !== null && t.dueOn >= today && t.dueOn <= weekEnd).length,
    doneThisMonth: done.filter((t) => t.completedAt?.startsWith(month)).length,
    onTimeRate: withDue.length ? Math.round((withDue.filter((t) => t.completedAt!.slice(0, 10) <= t.dueOn!).length / withDue.length) * 100) : null,
    byPerson: [...people.values()].sort((a, b) => b.overdue - a.overdue || b.open - a.open || a.name.localeCompare(b.name)),
  };
}
