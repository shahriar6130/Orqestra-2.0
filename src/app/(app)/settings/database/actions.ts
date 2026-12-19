"use server";
import { demoLock } from "@/lib/demo-site";
// Issue #21: employee CSV import from Settings → Database.
import { revalidatePath } from "next/cache";
import { confirmPassword } from "@/server/confirm-password";
import { Forbidden } from "@/server/guard";
import { importEmployeesCsv, TransferError, type ImportRowResult } from "@/server/hr/transfer";

export type ImportState = { error?: string; results?: ImportRowResult[] };

export async function importEmployeesAction(_prev: ImportState, form: FormData): Promise<ImportState> {
  { const locked = demoLock(); if (locked) return { error: locked } as never; }
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose a CSV file." };
  if (file.size > 512 * 1024) return { error: "That file is too large. Import at most 200 people at a time." };
  if (form.get("confirmed") !== "on") return { error: "Confirm that the company mailboxes exist and the onboarding contacts are verified." };
  const check = await confirmPassword(form.get("password"));
  if (!check.ok) return { error: check.error };
  try {
    const results = await importEmployeesCsv(await file.text(), { createDepartments: form.get("createDepartments") === "on" });
    revalidatePath("/employees");
    revalidatePath("/departments");
    return { results };
  } catch (error) {
    if (error instanceof Forbidden) return { error: "Only a Super Admin can import employees." };
    if (error instanceof TransferError) return { error: error.message };
    throw error;
  }
}
