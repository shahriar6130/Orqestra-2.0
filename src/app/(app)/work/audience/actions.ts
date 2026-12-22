"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { updateAudienceMember } from "@/server/hiring/audience";

export async function saveContact(id: string, form: FormData) {
  if (typeof id !== "string" || !id.trim()) redirect("/work/audience");
  const ok = await updateAudienceMember(id, { name: form.get("name"), phone: form.get("phone") });
  const path = `/work/audience/${encodeURIComponent(id)}`;
  if (!ok) redirect(`${path}?edit=1&error=1`);
  revalidatePath("/work/audience", "layout");
  redirect(path);
}
