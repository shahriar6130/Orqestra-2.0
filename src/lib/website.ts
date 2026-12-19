// The small, editable text of the public jobs website, and its safe defaults.
import { z } from "zod";

export const WEBSITE_LIMITS = { headline: 90, intro: 400, about: 1200, contact: 120 } as const;

const optional = (max: number, message: string) =>
  z.string().trim().max(max, message).transform((v) => (v === "" ? null : v));

export const WebsiteContentSchema = z.object({
  headline: optional(WEBSITE_LIMITS.headline, `Keep the headline under ${WEBSITE_LIMITS.headline} characters.`),
  intro: optional(WEBSITE_LIMITS.intro, `Keep the intro under ${WEBSITE_LIMITS.intro} characters.`),
  about: optional(WEBSITE_LIMITS.about, `Keep "About us" under ${WEBSITE_LIMITS.about} characters.`),
  contact: z.string().trim().max(WEBSITE_LIMITS.contact, "That contact address is too long.").transform((v) => (v === "" ? null : v))
    .refine((v) => v === null || z.email().safeParse(v).success, "Enter a valid email address, or leave it empty."),
});
export type WebsiteContent = z.infer<typeof WebsiteContentSchema>;

export type PublicWebsite = { active: boolean; headline: string; intro: string; about: string | null; contact: string | null; custom: { headline: boolean; intro: boolean } };

export const DEFAULT_INTRO = "Create a free account, apply in a couple of minutes, and take a short written interview with our AI interviewer whenever suits you. A person reads the result and makes every decision.";

/** What visitors see: the saved text, or the defaults for anything left empty. */
export function resolveWebsite(row: { siteActive: boolean; siteHeadline: string | null; siteIntro: string | null; siteAbout: string | null; siteContact: string | null } | null, company: string): PublicWebsite {
  return {
    active: row?.siteActive ?? true,
    headline: row?.siteHeadline?.trim() || `Find your next role at ${company}`,
    intro: row?.siteIntro?.trim() || DEFAULT_INTRO,
    about: row?.siteAbout?.trim() || null,
    contact: row?.siteContact?.trim() || null,
    custom: { headline: Boolean(row?.siteHeadline?.trim()), intro: Boolean(row?.siteIntro?.trim()) },
  };
}
