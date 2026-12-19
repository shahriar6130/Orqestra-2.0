import { describe, expect, it } from "vitest";
import { commonCompanyDomain, domainFromWebsite, suggestCompanyEmail } from "./company-email";

describe("company email suggestions (#27)", () => {
  it("reads the domain from the website", () => {
    expect(domainFromWebsite("https://www.brightwave.example/about")).toBe("brightwave.example");
    expect(domainFromWebsite("doritos.com")).toBe("doritos.com");
    expect(domainFromWebsite("gmail.com")).toBeNull();
    expect(domainFromWebsite("")).toBeNull();
  });
  it("falls back to the most common company domain", () => {
    expect(commonCompanyDomain(["a@gmail.com", "b@co.example", "c@co.example", "d@other.example"])).toBe("co.example");
    expect(commonCompanyDomain(["a@gmail.com"])).toBeNull();
  });
  it("builds first.last and avoids taken addresses", () => {
    expect(suggestCompanyEmail("Nadia  Rahman", "co.example")).toBe("nadia.rahman@co.example");
    expect(suggestCompanyEmail("José Álvarez-Ruiz", "co.example")).toBe("jose.alvarez-ruiz@co.example");
    expect(suggestCompanyEmail("Nadia Rahman", "co.example", new Set(["nadia.rahman@co.example"]))).toBe("nadia.rahman2@co.example");
    expect(suggestCompanyEmail("Nadia", null)).toBe("");
  });
});

describe("company domain (issue #53)", () => {
  it("builds a domain that resembles the company name", async () => {
    const { suggestDomainFromName } = await import("./company-email");
    expect(suggestDomainFromName("Doritos")).toBe("doritos.com");
    expect(suggestDomainFromName("Acme Trading Ltd.")).toBe("acmetrading.com");
    expect(suggestDomainFromName("Nadia & Sons Pvt Limited")).toBe("nadiaandsons.com");
    expect(suggestDomainFromName("Café Ünal")).toBe("cafeunal.com");
    expect(suggestDomainFromName("!")).toBeNull();
  });

  it("validates domains", async () => {
    const { normalizeDomain } = await import("./company-email");
    expect(normalizeDomain(" @Corp.Doritos.LOCAL. ")).toBe("corp.doritos.local");
    for (const bad of ["doritos", "-a.com", "a b.com", "a..com", "http://a.com", ""]) expect(normalizeDomain(bad)).toBeNull();
  });

  it("prefers the saved domain, then website, then accounts, then the name", async () => {
    const { resolveCompanyDomain } = await import("./company-email");
    expect(resolveCompanyDomain({ emailDomain: "set.org", website: "https://site.com", name: "Doritos" }, ["a@acc.com"])).toBe("set.org");
    expect(resolveCompanyDomain({ website: "https://www.site.com", name: "Doritos" })).toBe("site.com");
    expect(resolveCompanyDomain({ name: "Doritos" }, ["a@gmail.com", "b@acc.com"])).toBe("acc.com");
    expect(resolveCompanyDomain({ name: "Doritos" })).toBe("doritos.com");
  });
});
