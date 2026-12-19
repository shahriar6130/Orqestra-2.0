// The public jobs website: whether it is open, and its small pieces of text. Reading is public (it is what
// visitors see); changing needs a Super Admin and leaves an audit event.
import { rolesFor } from "@/lib/roles";
import { WebsiteContentSchema, resolveWebsite, type PublicWebsite } from "@/lib/website";
import { databaseUrl } from "@/server/database-config";
import { db } from "@/server/db";
import { emit } from "@/server/events";
import { requireRole } from "@/server/guard";

export class WebsiteError extends Error {}

export async function getWebsite(): Promise<PublicWebsite & { company: string }> {
  const org = await db.organisation.findFirst({ select: { name: true, siteActive: true, siteHeadline: true, siteIntro: true, siteAbout: true, siteContact: true } });
  const company = org?.name ?? "Orqestra";
  return { ...resolveWebsite(org, company), company };
}

export async function setWebsiteActive(active: boolean): Promise<void> {
  const actor = await requireRole(...rolesFor("data.manage"));
  const org = await db.organisation.findFirst({ select: { id: true } });
  if (!org) throw new WebsiteError("No company is set up yet.");
  await db.organisation.update({ where: { id: org.id }, data: { siteActive: active } });
  await emit(actor.id, "settings.updated", "Organisation", org.id, { fields: ["website"], active });
}

export async function updateWebsiteContent(input: unknown): Promise<void> {
  const actor = await requireRole(...rolesFor("data.manage"));
  const parsed = WebsiteContentSchema.safeParse(input);
  if (!parsed.success) throw new WebsiteError(parsed.error.issues[0]?.message ?? "Check the text and try again.");
  const org = await db.organisation.findFirst({ select: { id: true } });
  if (!org) throw new WebsiteError("No company is set up yet.");
  const v = parsed.data;
  await db.organisation.update({ where: { id: org.id }, data: { siteHeadline: v.headline, siteIntro: v.intro, siteAbout: v.about, siteContact: v.contact } });
  await emit(actor.id, "settings.updated", "Organisation", org.id, { fields: ["website text"] });
}

/** For APIs and sign-in: is the public website open? A company that is not set up yet counts as closed. */
export async function isWebsiteActive(): Promise<boolean> {
  if (!databaseUrl()) return false;
  try { return (await db.organisation.findFirst({ select: { siteActive: true } }))?.siteActive ?? false; }
  catch { return false; }
}
