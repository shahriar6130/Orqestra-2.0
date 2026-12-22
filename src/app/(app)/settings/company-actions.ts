"use server";
import { demoLock } from "@/lib/demo-site";
// Super Admin edits company details and the email domain. Saving needs the person's password again.
import { revalidatePath } from "next/cache";
import { confirmPassword } from "@/server/confirm-password";
import { Forbidden } from "@/server/guard";
import { clearCompanyLogo, ProfileError, setCompanyLogo, updateCompanyProfile } from "@/server/org/profile";

export type CompanyState = { error?: string; ok?: string };

export async function saveCompanyAction(_prev: CompanyState, form: FormData): Promise<CompanyState> {
  { const locked = demoLock(); if (locked) return { error: locked } as never; }
  const check = await confirmPassword(form.get("password"));
  if (!check.ok) return { error: check.error };
  try {
    const raw = Object.fromEntries([...form.entries()].filter(([k]) => k !== "password" && !k.startsWith("$ACTION")));
    await updateCompanyProfile(raw);
    revalidatePath("/settings");
    revalidatePath("/employees/new");
    return { ok: "Company details saved." };
  } catch (error) {
    if (error instanceof Forbidden) return { error: "Only a Super Admin can change company details." };
    if (error instanceof ProfileError) return { error: error.message };
    throw error;
  }
}

/** Saves a new company logo, or removes it when `remove` is set. Both need the person's password. */
export async function saveLogoAction(_prev: CompanyState, form: FormData): Promise<CompanyState> {
  { const locked = demoLock(); if (locked) return { error: locked } as never; }
  const check = await confirmPassword(form.get("password"));
  if (!check.ok) return { error: check.error };
  try {
    if (form.get("remove") === "1") { await clearCompanyLogo(); revalidateEverywhere(); return { ok: "The logo was removed." }; }
    const file = form.get("logo");
    if (!(file instanceof File) || file.size === 0) return { error: "Choose an image first." };
    await setCompanyLogo(new Uint8Array(await file.arrayBuffer()));
    revalidateEverywhere();
    return { ok: "The company logo was updated." };
  } catch (error) {
    if (error instanceof Forbidden) return { error: "Only a Super Admin can change the logo." };
    if (error instanceof ProfileError) return { error: error.message };
    throw error;
  }
}

function revalidateEverywhere() {
  revalidatePath("/", "layout");
}
