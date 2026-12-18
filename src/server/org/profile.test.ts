import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ update: vi.fn(), first: vi.fn(), emit: vi.fn(), save: vi.fn(), remove: vi.fn() }));
vi.mock("@/server/storage", () => ({ saveLogo: m.save, removeLogo: m.remove }));
vi.mock("@/server/guard", () => ({ requireRole: async () => ({ id: "owner", role: "SUPER_ADMIN" }) }));
vi.mock("@/server/db", () => ({ db: { organisation: { findFirst: m.first, update: m.update } } }));
vi.mock("@/server/events", () => ({ emit: m.emit }));

import { clearCompanyLogo, CompanyProfileSchema, ProfileError, setCompanyLogo, updateCompanyProfile } from "./profile";

beforeEach(() => { vi.resetAllMocks(); });

describe("company profile", () => {
  const input = { name: "Doritos", legalName: "", website: "", country: "bd", emailDomain: " Doritos.COM ", industry: "", sizeBand: "", address: "", phone: "" };

  it("normalises and saves, turning blanks into null", async () => {
    m.first.mockResolvedValue({ id: "org1" });
    await updateCompanyProfile(input);
    expect(m.update).toHaveBeenCalledWith({ where: { id: "org1" }, data: expect.objectContaining({ name: "Doritos", country: "BD", emailDomain: "doritos.com", legalName: null }) });
    expect(m.emit).toHaveBeenCalledWith("owner", "settings.updated", "Organisation", "org1", expect.anything());
  });

  it("refuses bad input with a readable message", async () => {
    expect(CompanyProfileSchema.safeParse({ ...input, emailDomain: "nodots" }).success).toBe(false);
    await expect(updateCompanyProfile({ ...input, name: "x" })).rejects.toThrow(/company name/);
    expect(m.update).not.toHaveBeenCalled();
  });
});

describe("company logo", () => {
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);

  it("stores a real image and points the company at it", async () => {
    m.first.mockResolvedValue({ id: "org1" });
    m.save.mockResolvedValue("branding/logo.png");
    await setCompanyLogo(png);
    expect(m.save).toHaveBeenCalledWith(png, "png");
    expect(m.update).toHaveBeenCalledWith({ where: { id: "org1" }, data: { logoPath: "branding/logo.png" } });
    expect(m.emit).toHaveBeenCalledWith("owner", "settings.updated", "Organisation", "org1", { fields: ["logo"] });
  });

  it("refuses empty files, other file types (by content) and anything over 2 MB", async () => {
    m.first.mockResolvedValue({ id: "org1" });
    await expect(setCompanyLogo(new Uint8Array())).rejects.toBeInstanceOf(ProfileError);
    await expect(setCompanyLogo(new TextEncoder().encode("<svg onload=alert(1)>"))).rejects.toThrow(/PNG, JPEG or WebP/);
    const big = new Uint8Array(2 * 1024 * 1024 + 1); big.set(png);
    await expect(setCompanyLogo(big)).rejects.toThrow(/2 MB/);
    expect(m.save).not.toHaveBeenCalled();
  });

  it("removes the logo from the company and from storage", async () => {
    m.first.mockResolvedValue({ id: "org1" });
    await clearCompanyLogo();
    expect(m.update).toHaveBeenCalledWith({ where: { id: "org1" }, data: { logoPath: null } });
    expect(m.remove).toHaveBeenCalled();
  });
});
