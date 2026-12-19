"use server";
import { demoLock } from "@/lib/demo-site";
import { revalidatePath } from "next/cache";
import { Forbidden } from "@/server/guard";
import { setWebsiteActive, updateWebsiteContent, WebsiteError } from "@/server/org/website";

export type WebsiteState = { error?: string; ok?: string };

function refresh() { revalidatePath("/", "layout"); }

export async function toggleWebsiteAction(active: boolean): Promise<WebsiteState> {
  { const locked = demoLock(); if (locked) return { error: locked } as never; }
  try { await setWebsiteActive(active); refresh(); return { ok: active ? "The website is live." : "The website is switched off." }; }
  catch (e) {
    if (e instanceof Forbidden) return { error: "Only a Super Admin can change the website." };
    if (e instanceof WebsiteError) return { error: e.message };
    throw e;
  }
}

export async function saveWebsiteTextAction(_prev: WebsiteState, form: FormData): Promise<WebsiteState> {
  try {
    await updateWebsiteContent({ headline: form.get("headline") ?? "", intro: form.get("intro") ?? "", about: form.get("about") ?? "", contact: form.get("contact") ?? "" });
    refresh();
    return { ok: "Website text saved." };
  } catch (e) {
    if (e instanceof Forbidden) return { error: "Only a Super Admin can change the website." };
    if (e instanceof WebsiteError) return { error: e.message };
    throw e;
  }
}
