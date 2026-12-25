// Projects: a team works on a goal together. Pure rules (no database, no clock) so they can be tested in isolation.
//
//   create ─▶ the creator leads it; each person invited gets a request (INVITED)
//   INVITED ──accept──▶ ACTIVE (works on it)      INVITED ──decline (reason)──▶ DECLINED
//   ACTIVE ──leave──▶ LEFT   ACTIVE ──a lead removes──▶ REMOVED      (DECLINED, LEFT and REMOVED people can be invited again)
//   project: ACTIVE ⇄ ON_HOLD, ACTIVE ─▶ COMPLETED (when no task is open) or CANCELLED
export type ProjectState = "ACTIVE" | "ON_HOLD" | "COMPLETED" | "CANCELLED";
export type MemberState = "INVITED" | "ACTIVE" | "DECLINED" | "REMOVED" | "LEFT";
export type MemberRole = "LEAD" | "MEMBER";
export type MemberCore = { userId: string; role: MemberRole; state: MemberState };

export const NAME_MIN = 3, NAME_MAX = 120, TEXT_MIN = 10, TEXT_MAX = 4000, GOAL_MAX = 1000, ROLE_TITLE_MAX = 60;
export const PROJECT_PRIORITIES = ["low", "normal", "high"] as const;
export const PROJECT_STATE_LABEL: Record<ProjectState, string> = { ACTIVE: "Active", ON_HOLD: "On hold", COMPLETED: "Completed", CANCELLED: "Cancelled" };
export const MEMBER_STATE_LABEL: Record<MemberState, string> = { INVITED: "Request sent", ACTIVE: "On the team", DECLINED: "Declined", REMOVED: "Removed", LEFT: "Left" };

const ymd = (v: unknown): string | null | "bad" => {
  if (v === undefined || v === null || v === "") return null;
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return "bad";
  const d = new Date(`${v}T00:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v ? "bad" : v;
};

export type ProjectInput = { name: string; description: string; goal: string | null; priority: "low" | "normal" | "high"; startOn: string | null; dueOn: string | null };

export function checkProject(raw: { name?: unknown; description?: unknown; goal?: unknown; priority?: unknown; startOn?: unknown; dueOn?: unknown }): { ok: true; value: ProjectInput } | { ok: false; error: string } {
  const str = (v: unknown) => (typeof v === "string" ? v.replace(/\r\n/g, "\n").trim() : "");
  const name = str(raw.name), description = str(raw.description), goal = str(raw.goal);
  if (name.length < NAME_MIN) return { ok: false, error: `Give the project a name of at least ${NAME_MIN} characters.` };
  if (name.length > NAME_MAX) return { ok: false, error: `Keep the name under ${NAME_MAX} characters.` };
  if (description.length < TEXT_MIN) return { ok: false, error: "Describe what the project is about, so the team knows what they are joining." };
  if (description.length > TEXT_MAX) return { ok: false, error: `Keep the description under ${TEXT_MAX} characters.` };
  if (goal.length > GOAL_MAX) return { ok: false, error: `Keep the goal under ${GOAL_MAX} characters.` };
  const startOn = ymd(raw.startOn), dueOn = ymd(raw.dueOn);
  if (startOn === "bad" || dueOn === "bad") return { ok: false, error: "Use a valid date." };
  if (startOn && dueOn && dueOn < startOn) return { ok: false, error: "The due date cannot be before the start date." };
  const priority = (PROJECT_PRIORITIES as readonly string[]).includes(raw.priority as string) ? (raw.priority as ProjectInput["priority"]) : "normal";
  return { ok: true, value: { name, description, goal: goal || null, priority, startOn, dueOn } };
}

export const isLead = (members: MemberCore[], userId: string) => members.some((m) => m.userId === userId && m.role === "LEAD" && m.state === "ACTIVE");
export const isMember = (members: MemberCore[], userId: string) => members.some((m) => m.userId === userId && m.state === "ACTIVE");

export function canInvite(c: { projectState: ProjectState; members: MemberCore[]; inviteeId: string; actorId: string; actorIsAdmin: boolean }): { ok: true; reinvite: boolean } | { ok: false; error: string } {
  if (c.projectState === "COMPLETED" || c.projectState === "CANCELLED") return { ok: false, error: "This project is closed, so nobody new can join." };
  if (!c.actorIsAdmin && !isLead(c.members, c.actorId)) return { ok: false, error: "Only a project lead can invite people." };
  if (c.inviteeId === c.actorId && isLead(c.members, c.actorId)) return { ok: false, error: "You are already on this project." };
  const row = c.members.find((m) => m.userId === c.inviteeId);
  if (!row) return { ok: true, reinvite: false };
  if (row.state === "ACTIVE") return { ok: false, error: "They are already on the team." };
  if (row.state === "INVITED") return { ok: false, error: "They already have a request waiting for an answer." };
  return { ok: true, reinvite: true };
}

export function respondToInvite(member: MemberCore, actorId: string, action: "accept" | "decline", reason = ""): { ok: true; state: "ACTIVE" } | { ok: true; state: "DECLINED"; reason: string } | { ok: false; error: string } {
  if (member.userId !== actorId) return { ok: false, error: "Only the person who was invited can answer." };
  if (member.state !== "INVITED") return { ok: false, error: "This request has already been answered." };
  if (action === "accept") return { ok: true, state: "ACTIVE" };
  const why = reason.trim().slice(0, TEXT_MAX);
  return why.length >= 3 ? { ok: true, state: "DECLINED", reason: why } : { ok: false, error: "Say why you are declining, so the lead can plan around it." };
}

export function memberExit(c: { member: MemberCore; ownerId: string; actorId: string; actorIsLead: boolean; actorIsAdmin: boolean; openTasks: number }): { ok: true; state: "LEFT" | "REMOVED" } | { ok: false; error: string } {
  if (c.member.userId === c.ownerId) return { ok: false, error: "The person who started the project cannot leave it. Close the project instead." };
  if (c.member.state !== "ACTIVE") return { ok: false, error: "They are not on the team." };
  if (c.actorId === c.member.userId) return c.openTasks > 0 ? { ok: false, error: `You still have ${c.openTasks} open task${c.openTasks === 1 ? "" : "s"} on this project. Finish them, or ask a lead to hand them over.` } : { ok: true, state: "LEFT" };
  if (!c.actorIsLead && !c.actorIsAdmin) return { ok: false, error: "Only a project lead can remove people." };
  return { ok: true, state: "REMOVED" };
}

export function setProjectState(current: ProjectState, action: "hold" | "resume" | "complete" | "cancel", c: { open: number }): { ok: true; state: ProjectState } | { ok: false; error: string } {
  if (current === "COMPLETED" || current === "CANCELLED") return { ok: false, error: "This project is already closed." };
  switch (action) {
    case "hold": return current === "ACTIVE" ? { ok: true, state: "ON_HOLD" } : { ok: false, error: "The project is already on hold." };
    case "resume": return current === "ON_HOLD" ? { ok: true, state: "ACTIVE" } : { ok: false, error: "The project is not on hold." };
    case "complete": return c.open === 0 ? { ok: true, state: "COMPLETED" } : { ok: false, error: `${c.open} task${c.open === 1 ? " is" : "s are"} still open. Finish or cancel them first.` };
    case "cancel": return { ok: true, state: "CANCELLED" };
  }
}

export type BoardColumn = "WAITING" | "TODO" | "DOING" | "REVIEW" | "DONE" | "CLOSED";
export const COLUMNS: { id: Exclude<BoardColumn, "CLOSED">; label: string }[] = [{ id: "TODO", label: "To do" }, { id: "DOING", label: "In progress" }, { id: "REVIEW", label: "In review" }, { id: "DONE", label: "Done" }];

export function boardColumn(t: { state: string; startedAt: boolean }): BoardColumn {
  switch (t.state) {
    case "PENDING_ACCEPT": return "WAITING";
    case "ACTIVE": return t.startedAt ? "DOING" : "TODO";
    case "SUBMITTED": return "REVIEW";
    case "DONE": return "DONE";
    default: return "CLOSED";
  }
}

export type ProgressFact = { state: string; dueOn: string | null; startedAt: boolean };
export function projectProgress(tasks: ProgressFact[], today: string): { total: number; done: number; open: number; inReview: number; overdue: number; percent: number } {
  const planned = tasks.filter((t) => t.state !== "CANCELLED" && t.state !== "DECLINED");
  const done = planned.filter((t) => t.state === "DONE").length;
  const open = planned.length - done;
  return {
    total: planned.length, done, open, inReview: planned.filter((t) => t.state === "SUBMITTED").length,
    overdue: planned.filter((t) => (t.state === "ACTIVE" || t.state === "PENDING_ACCEPT") && t.dueOn !== null && t.dueOn < today).length,
    percent: planned.length ? Math.round((done / planned.length) * 100) : 0,
  };
}
