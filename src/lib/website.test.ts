import { describe, expect, it } from "vitest";
import { resolveWebsite, WebsiteContentSchema } from "./website";

describe("website content", () => {
  it("turns empty fields into nothing and trims the rest", () => {
    expect(WebsiteContentSchema.parse({ headline: "  Join us ", intro: "", about: "  ", contact: "" })).toEqual({ headline: "Join us", intro: null, about: null, contact: null });
  });
  it("limits lengths and checks the contact address", () => {
    expect(WebsiteContentSchema.safeParse({ headline: "x".repeat(91), intro: "", about: "", contact: "" }).success).toBe(false);
    expect(WebsiteContentSchema.safeParse({ headline: "", intro: "", about: "", contact: "not-an-email" }).success).toBe(false);
    expect(WebsiteContentSchema.safeParse({ headline: "", intro: "", about: "", contact: "jobs@acme.com" }).success).toBe(true);
  });
  it("falls back to defaults, and is open when nothing is saved", () => {
    const w = resolveWebsite(null, "Acme");
    expect(w).toMatchObject({ active: true, headline: "Find your next role at Acme", about: null, contact: null, custom: { headline: false, intro: false } });
    const c = resolveWebsite({ siteActive: false, siteHeadline: "Build with us", siteIntro: null, siteAbout: "About", siteContact: "a@b.co" }, "Acme");
    expect(c).toMatchObject({ active: false, headline: "Build with us", about: "About", contact: "a@b.co", custom: { headline: true, intro: false } });
  });
});
