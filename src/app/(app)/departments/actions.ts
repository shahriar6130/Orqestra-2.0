"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { Forbidden } from "@/server/guard";
import { confirmPassword } from "@/server/confirm-password";
import { createDepartment, DepartmentError, renameDepartment, mergeDepartments } from "@/server/hr/departments";

export type DepartmentFormState = { error?: string; success?: string; name?: string };

async function submit(form: FormData, id?: FormDataEntryValue | null): Promise<DepartmentFormState> {
  const name = form.get("name");
  try {
    if (id === undefined) {
      // Issue #17: adding a department asks for the person's password.
      const check = await confirmPassword(form.get("password"));
      if (!check.ok) return { error: check.error, name: typeof name === "string" ? name.slice(0, 120) : "" };
      await createDepartment(name);
    }
    else await renameDepartment(id, name);
  } catch (error) {
    if (error instanceof Forbidden) return { error: "You do not have access to manage departments." };
    if (error instanceof DepartmentError) return { error: error.message, name: typeof name === "string" ? name.slice(0, 120) : "" };
    throw error;
  }
  revalidatePath("/departments");
  revalidatePath("/(app)/employees", "layout");
  return { success: id === undefined ? "Department added." : "Department renamed." };
}

export async function createDepartmentAction(_previous: DepartmentFormState, form: FormData): Promise<DepartmentFormState> {
  const result = await submit(form);
  if (result.success) redirect("/departments");
  return result;
}

export async function renameDepartmentAction(_previous: DepartmentFormState, form: FormData): Promise<DepartmentFormState> {
  return submit(form, form.get("id"));
}

export async function mergeDepartmentsAction(_previous: DepartmentFormState, form: FormData): Promise<DepartmentFormState> {
  try {
    if (form.get("acknowledged") !== "yes") return { error: "Review the departments before confirming the merger." };
    await mergeDepartments({ sourceId: form.get("sourceId"), targetId: form.get("targetId"), confirmation: form.get("confirmation"), expectedTargetName: form.get("expectedTargetName") });
  } catch (error) {
    if (error instanceof Forbidden) return { error: "Only a Super Admin can merge departments." };
    if (error instanceof DepartmentError) return { error: error.message };
    throw error;
  }
  revalidatePath("/departments");
  revalidatePath("/(app)", "layout");
  return { success: "Departments merged. The source remains in merger history." };
}
