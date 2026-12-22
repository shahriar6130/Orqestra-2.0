import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ confirm: vi.fn(), verify: vi.fn(), forget: vi.fn(), save: vi.fn(), emit: vi.fn(), local: vi.fn(), probe: vi.fn() }));
vi.mock("@/server/guard", () => ({ requireRole: async () => ({ id: "owner" }), Forbidden: class extends Error {} }));
vi.mock("@/server/confirm-password", () => ({ confirmPassword: m.confirm }));
vi.mock("@/server/database-config", () => ({ forgetOfficeDatabase: m.forget, saveOfficeDatabase: m.save }));
vi.mock("@/server/events", () => ({ emit: m.emit }));
vi.mock("@/server/office-bootstrap", async () => ({
  isLocalSetup: m.local, verifyExistingOfficeDatabase: m.verify, probeOfficeDatabase: m.probe,
  OfficeDatabaseError: class extends Error {}, parseDatabaseUrl: (await vi.importActual<typeof import("@/server/office-bootstrap")>("@/server/office-bootstrap")).parseDatabaseUrl,
}));
vi.mock("next/navigation", () => ({ redirect: (p: string) => { throw new Error(`NEXT_REDIRECT ${p}`); } }));

import { changeDatabaseAction, testDatabaseAction } from "./database-actions";
const URL_OK = "postgresql://me@localhost:5432/orq2";
const form = (o: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, v); return f; };

beforeEach(() => { vi.resetAllMocks(); m.local.mockResolvedValue(true); m.confirm.mockResolvedValue({ ok: true }); });

describe("changing the database from Settings (issue #42)", () => {
  it("refuses on a hosted server", async () => {
    m.local.mockResolvedValue(false);
    expect((await changeDatabaseAction({}, form({ databaseUrl: URL_OK, confirmName: "orq2", password: "x" }))).error).toMatch(/set by its administrator/);
    expect(m.save).not.toHaveBeenCalled();
  });

  it("needs the database name typed, before anything else", async () => {
    expect((await changeDatabaseAction({}, form({ databaseUrl: URL_OK, confirmName: "other", password: "x" }))).error).toMatch(/Type the database name "orq2"/);
    expect(m.confirm).not.toHaveBeenCalled(); expect(m.save).not.toHaveBeenCalled();
  });

  it("needs the right password", async () => {
    m.confirm.mockResolvedValue({ ok: false, error: "That password is not correct." });
    expect((await changeDatabaseAction({}, form({ databaseUrl: URL_OK, confirmName: "orq2", password: "bad" }))).error).toMatch(/not correct/);
    expect(m.verify).not.toHaveBeenCalled(); expect(m.save).not.toHaveBeenCalled();
  });

  it("only switches after the database verifies, then audits and redirects", async () => {
    await expect(changeDatabaseAction({}, form({ databaseUrl: URL_OK, confirmName: "orq2", password: "ok" }))).rejects.toThrow("NEXT_REDIRECT /");
    expect(m.verify).toHaveBeenCalledWith(expect.stringContaining("/orq2"));
    expect(m.emit).toHaveBeenCalledWith("owner", "settings.updated", "Settings", "database", { database: "orq2" });
    expect(m.forget).toHaveBeenCalled(); expect(m.save).toHaveBeenCalledWith(expect.stringContaining("/orq2"));
  });

  it("rejects a URL that is not a PostgreSQL URL (online hosts are fine now)", async () => {
    expect((await changeDatabaseAction({}, form({ databaseUrl: "https://db.example.com/x", confirmName: "x", password: "p" }))).error).toMatch(/PostgreSQL connection URL/);
  });
});

describe("checking a database (issue #42)", () => {
  it("reports unreachable, empty and ready databases", async () => {
    m.probe.mockResolvedValueOnce({ reachable: false, database: "orq2", hasCompany: false, hasTables: false });
    expect((await testDatabaseAction({}, form({ databaseUrl: URL_OK }))).error).toMatch(/Could not connect/);
    m.probe.mockResolvedValueOnce({ reachable: true, database: "orq2", hasCompany: false, hasTables: false });
    expect((await testDatabaseAction({}, form({ databaseUrl: URL_OK }))).error).toMatch(/no Orqestra company/);
    m.probe.mockResolvedValueOnce({ reachable: true, database: "orq2", hasCompany: true, hasTables: true });
    expect(await testDatabaseAction({}, form({ databaseUrl: URL_OK }))).toMatchObject({ database: "orq2" });
  });
});
