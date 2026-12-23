"use server";
// Super Admin: what the AI interview allows (the interview itself, voice, typing, reading questions aloud).
import { revalidatePath } from "next/cache";
import { demoLock } from "@/lib/demo-site";
import { rolesFor } from "@/lib/roles";
import { emit } from "@/server/events";
import { Forbidden, requireRole } from "@/server/guard";
import { InterviewSettingsSchema, saveInterviewSettings } from "@/server/interview-settings";

export type InterviewFormState = { error?: string; ok?: string };

export async function saveInterviewSettingsAction(_prev: InterviewFormState, form: FormData): Promise<InterviewFormState> {
  { const locked = demoLock(); if (locked) return { error: locked }; }
  let actor;
  try { actor = await requireRole(...rolesFor("data.manage")); } catch (e) { if (e instanceof Forbidden) return { error: "Only a Super Admin can change this." }; throw e; }
  const on = (k: string) => form.get(k) === "on";
  const parsed = InterviewSettingsSchema.safeParse({ enabled: on("enabled"), voice: on("voice"), typing: on("typing"), readAloud: on("readAloud") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the choices." };
  await saveInterviewSettings(parsed.data);
  await emit(actor.id, "settings.updated", "Settings", "interview", { ...parsed.data });
  revalidatePath("/settings");
  revalidatePath("/jobs", "layout");
  return { ok: "Saved. The next interview uses these choices." };
}
