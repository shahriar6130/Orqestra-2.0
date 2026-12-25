// Super Admin edits the company profile and the email domain used for sign-in addresses.
import { z } from "zod";
import { normalizeDomain } from "@/lib/company-email";
import { INDUSTRIES, LOGO_MAX_BYTES, SIZE_BANDS, sniffLogo } from "@/lib/setup-schema";
import { removeLogo, saveLogo } from "@/server/storage";
import { rolesFor } from "@/lib/roles";
import { db } from "@/server/db";
import { emit } from "@/server/events";
import { requireRole } from "@/server/guard";
import { forgetOrganisation } from "@/server/org/setup";

const blank = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v);
const text = (max: number) => z.preprocess(blank, z.string().trim().max(max).optional());

export const CompanyProfileSchema = z.object({
  name: z.string().trim().min(2, "Enter the company name.").max(120),
  legalName: text(160),
  industry: z.preprocess(blank, z.enum(INDUSTRIES).optional()),
  sizeBand: z.preprocess(blank, z.enum(SIZE_BANDS).optional()),
  address: text(300),
  phone: text(40),
  website: z.preprocess(blank, z.string().trim().max(200).url("Enter a full web address, starting with https://").optional()),
  country: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/, "Use a two-letter country code, for example BD.").default("BD"),
  emailDomain: z.preprocess(blank, z.string().transform((v, ctx) => {
    const d = normalizeDomain(v);
    if (!d) ctx.addIssue({ code: "custom", message: "Enter a domain such as company.com." });
    return d ?? "";
  }).optional()),
});
export type CompanyProfileInput = z.infer<typeof CompanyProfileSchema>;

export class ProfileError extends Error {}

export async function getCompanyProfile() {
  await requireRole(...rolesFor("data.manage"));
  return db.organisation.findFirst({ select: { id: true, name: true, legalName: true, industry: true, sizeBand: true, address: true, phone: true, website: true, country: true, emailDomain: true, logoPath: true } });
}

export async function updateCompanyProfile(raw: unknown): Promise<string[]> {
  const actor = await requireRole(...rolesFor("data.manage"));
  const parsed = CompanyProfileSchema.safeParse(raw);
  if (!parsed.success) throw new ProfileError(parsed.error.issues[0]?.message ?? "Check the details and try again.");
  const org = await db.organisation.findFirst({ select: { id: true } });
  if (!org) throw new ProfileError("No company is set up yet.");
  const d = parsed.data;
  const data = {
    name: d.name, legalName: d.legalName ?? null, industry: d.industry ?? null, sizeBand: d.sizeBand ?? null, address: d.address ?? null,
    phone: d.phone ?? null, website: d.website ?? null, country: d.country, emailDomain: d.emailDomain || null,
  };
  await db.organisation.update({ where: { id: org.id }, data });
  forgetOrganisation();
  await emit(actor.id, "settings.updated", "Organisation", org.id, { fields: Object.keys(data) });
  return Object.keys(data);
}

/** Replaces the company logo. Accepts PNG, JPEG or WebP up to 2 MB, checked by content, not by name. */
export async function setCompanyLogo(bytes: Uint8Array): Promise<void> {
  const actor = await requireRole(...rolesFor("data.manage"));
  if (bytes.length === 0) throw new ProfileError("Choose an image first.");
  if (bytes.length > LOGO_MAX_BYTES) throw new ProfileError("The logo must be 2 MB or smaller.");
  const kind = sniffLogo(bytes);
  if (!kind) throw new ProfileError("Use a PNG, JPEG or WebP image.");
  const org = await db.organisation.findFirst({ select: { id: true } });
  if (!org) throw new ProfileError("No company is set up yet.");
  const logoPath = await saveLogo(bytes, kind);
  await db.organisation.update({ where: { id: org.id }, data: { logoPath } });
  forgetOrganisation();
  await emit(actor.id, "settings.updated", "Organisation", org.id, { fields: ["logo"] });
}

export async function clearCompanyLogo(): Promise<void> {
  const actor = await requireRole(...rolesFor("data.manage"));
  const org = await db.organisation.findFirst({ select: { id: true } });
  if (!org) throw new ProfileError("No company is set up yet.");
  await db.organisation.update({ where: { id: org.id }, data: { logoPath: null } });
  forgetOrganisation();
  await removeLogo();
  await emit(actor.id, "settings.updated", "Organisation", org.id, { fields: ["logo"] });
}
