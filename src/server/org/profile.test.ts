import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ mx: vi.fn(), a: vi.fn(), txt: vi.fn(), setServers: vi.fn(), update: vi.fn(), first: vi.fn(), emit: vi.fn() }));
vi.mock("node:dns/promises", () => ({ Resolver: class { resolveMx = m.mx; resolve4 = m.a; resolveTxt = m.txt; setServers = m.setServers; } }));
vi.mock("@/server/guard", () => ({ requireRole: async () => ({ id: "owner", role: "SUPER_ADMIN" }) }));
vi.mock("@/server/db", () => ({ db: { organisation: { findFirst: m.first, update: m.update } } }));
vi.mock("@/server/events", () => ({ emit: m.emit }));

import { checkDomainDns, CompanyProfileSchema, ProfileError, updateCompanyProfile } from "./profile";

const dnsError = (code: string) => Object.assign(new Error(code), { code });
beforeEach(() => { vi.resetAllMocks(); });

describe("DNS check (issue #41)", () => {
  it("reports MX, mail host, SPF and DMARC when all exist", async () => {
    m.mx.mockResolvedValue([{ priority: 20, exchange: "b.mail.test" }, { priority: 10, exchange: "a.mail.test" }]);
    m.a.mockResolvedValue(["10.0.0.5"]);
    m.txt.mockImplementation(async (n: string) => n.startsWith("_dmarc") ? [["v=DMARC1; p=none"]] : [["google-site=x"], ["v=spf1 ", "include:mail.test ~all"]]);
    const rows = await checkDomainDns("Company.test");
    expect(rows.map((r) => r.status)).toEqual(["ok", "ok", "ok", "ok"]);
    expect(rows[0].detail).toBe("10 a.mail.test, 20 b.mail.test");
    expect(rows[2].detail).toBe("v=spf1 include:mail.test ~all");
  });

  it("marks missing records and skips the host lookup without MX", async () => {
    m.mx.mockRejectedValue(dnsError("ENODATA"));
    m.txt.mockResolvedValue([["unrelated"]]);
    const rows = await checkDomainDns("company.test");
    expect(rows.map((r) => [r.check, r.status])).toEqual([["Mail delivery (MX)", "missing"], ["Sender policy (SPF)", "missing"], ["Failure policy (DMARC)", "missing"]]);
    expect(m.a).not.toHaveBeenCalled();
  });

  it("reports an unreachable DNS server as an error, and uses the local server", async () => {
    m.mx.mockRejectedValue(dnsError("ETIMEOUT")); m.txt.mockRejectedValue(dnsError("ETIMEOUT"));
    const rows = await checkDomainDns("company.test", "192.168.1.1");
    expect(m.setServers).toHaveBeenCalledWith(["192.168.1.1"]);
    expect(rows[0]).toMatchObject({ status: "error", detail: "The DNS server did not answer in time." });
  });

  it("rejects bad domains and non-IP servers before any lookup", async () => {
    await expect(checkDomainDns("not a domain")).rejects.toBeInstanceOf(ProfileError);
    await expect(checkDomainDns("company.test", "dns.local")).rejects.toBeInstanceOf(ProfileError);
    expect(m.mx).not.toHaveBeenCalled();
  });
});

describe("company profile (issues #53, #41)", () => {
  const input = { name: "Doritos", legalName: "", website: "", country: "bd", emailDomain: " Doritos.COM ", dnsServer: "", industry: "", sizeBand: "", address: "", phone: "" };

  it("normalises and saves, turning blanks into null", async () => {
    m.first.mockResolvedValue({ id: "org1" });
    await updateCompanyProfile(input);
    expect(m.update).toHaveBeenCalledWith({ where: { id: "org1" }, data: expect.objectContaining({ name: "Doritos", country: "BD", emailDomain: "doritos.com", dnsServer: null, legalName: null }) });
    expect(m.emit).toHaveBeenCalledWith("owner", "settings.updated", "Organisation", "org1", expect.anything());
  });

  it("refuses bad input with a readable message", async () => {
    expect(CompanyProfileSchema.safeParse({ ...input, emailDomain: "nodots" }).success).toBe(false);
    expect(CompanyProfileSchema.safeParse({ ...input, dnsServer: "dns.local" }).success).toBe(false);
    await expect(updateCompanyProfile({ ...input, name: "x" })).rejects.toThrow(/company name/);
    expect(m.update).not.toHaveBeenCalled();
  });
});
