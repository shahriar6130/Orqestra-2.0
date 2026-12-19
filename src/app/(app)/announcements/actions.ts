"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { AnnouncementError, createAnnouncement, decideAnnouncement, markAnnouncementsRead } from "@/server/announcements";
import { Forbidden } from "@/server/guard";

export type AnnouncementState = { error?: string };

export async function createAnnouncementAction(_prev: AnnouncementState, form: FormData): Promise<AnnouncementState> {
  let waiting = false;
  try {
    const r = await createAnnouncement({ title: form.get("title"), body: form.get("body") });
    waiting = r.state === "PENDING";
  } catch (error) {
    if (error instanceof AnnouncementError) return { error: error.message };
    if (error instanceof Forbidden) return { error: "Sign in again to post an announcement." };
    throw error;
  }
  revalidatePath("/announcements");
  redirect(waiting ? "/announcements?submitted=1" : "/announcements");
}

export async function decideAnnouncementAction(id: string, decision: "PUBLISHED" | "REJECTED", note: string): Promise<AnnouncementState> {
  try {
    await decideAnnouncement(id, decision, note);
  } catch (error) {
    if (error instanceof AnnouncementError) return { error: error.message };
    if (error instanceof Forbidden) return { error: "Only an admin can decide on announcements." };
    throw error;
  }
  revalidatePath("/announcements");
  return {};
}

export async function markReadAction(ids: string[]): Promise<void> {
  try { await markAnnouncementsRead(ids); revalidatePath("/", "layout"); } catch { /* the badge simply stays */ }
}
