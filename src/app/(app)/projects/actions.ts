"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { Forbidden } from "@/server/guard";
import { addComment, answerInvite, changeProjectState, createProject, createProjectTask, inviteMembers, ProjectError, removeMember } from "@/server/projects";
import { TaskError } from "@/server/work-tasks";

export type ProjectFormState = { error?: string; ok?: string };

function describe(error: unknown): ProjectFormState {
  if (error instanceof ProjectError || error instanceof TaskError) return { error: error.message };
  if (error instanceof Forbidden) return { error: "You cannot do that on this project. Sign in again if this looks wrong." };
  throw error;
}
const parseInvitees = (v: FormDataEntryValue | null): unknown => { try { return typeof v === "string" && v ? JSON.parse(v) : []; } catch { return []; } };
const refresh = (id?: string) => { revalidatePath("/projects"); revalidatePath("/portal/tasks"); revalidatePath("/tasks"); revalidatePath("/portal"); if (id) revalidatePath(`/projects/${id}`); };

export async function createProjectAction(_prev: ProjectFormState, form: FormData): Promise<ProjectFormState> {
  let id: string;
  try {
    id = (await createProject({ name: form.get("name"), description: form.get("description"), goal: form.get("goal"), priority: form.get("priority"), startOn: form.get("startOn"), dueOn: form.get("dueOn"), invitees: parseInvitees(form.get("invitees")), message: form.get("message") })).id;
  } catch (e) { return describe(e); }
  refresh();
  redirect(`/projects/${id}`);
}

export async function inviteAction(projectId: string, invitees: { userId: string; roleTitle?: string }[], message: string): Promise<ProjectFormState> {
  try { const r = await inviteMembers(projectId, invitees, message); refresh(projectId); return { ok: `Request sent to ${r.invited} ${r.invited === 1 ? "person" : "people"}.` }; } catch (e) { return describe(e); }
}

export async function answerInviteAction(projectId: string, action: "accept" | "decline", reason: string): Promise<ProjectFormState> {
  try { await answerInvite(projectId, action === "accept" ? "accept" : "decline", reason); } catch (e) { return describe(e); }
  refresh(projectId);
  return {};
}

export async function removeMemberAction(projectId: string, userId: string): Promise<ProjectFormState> {
  try { const r = await removeMember(projectId, userId); refresh(projectId); return { ok: r.left ? "You left the project." : "Removed from the project." }; } catch (e) { return describe(e); }
}

export async function projectStateAction(projectId: string, action: "hold" | "resume" | "complete" | "cancel"): Promise<ProjectFormState> {
  try { await changeProjectState(projectId, action); } catch (e) { return describe(e); }
  refresh(projectId);
  return {};
}

export async function createProjectTaskAction(projectId: string, _prev: ProjectFormState, form: FormData): Promise<ProjectFormState> {
  try {
    await createProjectTask(projectId, { title: form.get("title"), description: form.get("description"), assigneeId: form.get("assigneeId"), reviewerId: form.get("reviewerId"), dueOn: form.get("dueOn"), priority: form.get("priority"), estimateHours: form.get("estimateHours") });
  } catch (e) { return describe(e); }
  refresh(projectId);
  return { ok: "Task added to the board." };
}

export async function addCommentAction(target: { projectId?: string; taskId?: string }, body: string): Promise<ProjectFormState> {
  try { await addComment(target, body); } catch (e) { return describe(e); }
  if (target.projectId) revalidatePath(`/projects/${target.projectId}`);
  if (target.taskId) revalidatePath(`/tasks/${target.taskId}`);
  return {};
}
