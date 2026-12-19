"use server";
import { unlockSetup } from "@/server/setup-gate";

export async function unlockSetupAction(form: FormData): Promise<{ error?: string }> {
  const r = await unlockSetup(form.get("key"));
  return r.ok ? {} : { error: r.error };
}
