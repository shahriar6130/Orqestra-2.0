"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { TaskAction } from "@/lib/work-tasks";
import { Forbidden } from "@/server/guard";
import { actOnTask, createTask, TaskError } from "@/server/work-tasks";

export type TaskFormState = { error?: string };

export async function createTaskAction(_prev: TaskFormState, form: FormData): Promise<TaskFormState> {
  let id: string;
  try {
    id = (await createTask({ title: form.get("title"), description: form.get("description"), assigneeId: form.get("assigneeId"), dueOn: form.get("dueOn"), priority: form.get("priority"), force: form.get("force") })).id;
  } catch (error) {
    if (error instanceof TaskError) return { error: error.message };
    if (error instanceof Forbidden) return { error: "Sign in again to assign a task." };
    throw error;
  }
  revalidatePath("/portal/tasks"); revalidatePath("/tasks");
  redirect(`/tasks/${id}`);
}

export async function taskActionAction(id: string, action: TaskAction, note: string): Promise<TaskFormState> {
  try {
    await actOnTask(id, action, note);
  } catch (error) {
    if (error instanceof TaskError) return { error: error.message };
    if (error instanceof Forbidden) return { error: "You cannot do that with this task." };
    throw error;
  }
  revalidatePath(`/tasks/${id}`); revalidatePath("/portal/tasks"); revalidatePath("/tasks"); revalidatePath("/portal");
  return {};
}
