import { beforeEach, describe, expect, it, vi } from "vitest";

const stubs = vi.hoisted(() => ({ local: vi.fn(), verify: vi.fn(), save: vi.fn(), forget: vi.fn() }));
vi.mock("@/server/office-bootstrap", async (original) => ({
  ...await original<typeof import("@/server/office-bootstrap")>(),
  isLocalSetup: stubs.local, verifyExistingOfficeDatabase: stubs.verify,
}));
vi.mock("@/server/database-config", () => ({ saveOfficeDatabase: stubs.save, forgetOfficeDatabase: stubs.forget }));
vi.mock("next/navigation", () => ({ redirect: (path: string) => { throw new Error(`Redirect ${path}`); } }));

import { forgetSavedDatabase, reconnectOfficeDatabase } from "./actions";
import { OfficeDatabaseError } from "@/server/office-bootstrap";

const form = (databaseUrl: string) => { const fd = new FormData(); fd.set("databaseUrl", databaseUrl); return fd; };
const good = "postgresql://office:pw@localhost:5432/orqestra_office";

describe("database recovery actions (issue #13)", () => {
  beforeEach(() => { vi.clearAllMocks(); stubs.local.mockResolvedValue(true); stubs.verify.mockResolvedValue(undefined); });

  it("refuses to change the database outside the local setup", async () => {
    stubs.local.mockResolvedValue(false);
    expect(await reconnectOfficeDatabase({}, form(good))).toEqual({ error: "Only the local setup can change the database." });
    await expect(forgetSavedDatabase()).rejects.toThrow("Redirect /database-unavailable");
    expect(stubs.save).not.toHaveBeenCalled();
    expect(stubs.forget).not.toHaveBeenCalled();
  });

  it("rejects malformed URLs before connecting", async () => {
    for (const url of ["", "https://example.com/db", "postgresql://u@db.example.com:5432/orq?host=other", "postgresql://u@localhost:5432/postgres"]) {
      expect((await reconnectOfficeDatabase({}, form(url))).error).toMatch(/PostgreSQL connection URL/);
    }
    expect(stubs.verify).not.toHaveBeenCalled();
  });

  it("reports a database without a company and keeps the saved choice", async () => {
    stubs.verify.mockRejectedValue(new OfficeDatabaseError("That database has no Orqestra company. To start a new company, set up again instead."));
    expect((await reconnectOfficeDatabase({}, form(good))).error).toMatch(/no Orqestra company/);
    expect(stubs.save).not.toHaveBeenCalled();
    expect(stubs.forget).not.toHaveBeenCalled();
  });

  it("saves a verified company database and returns to the role chooser", async () => {
    await expect(reconnectOfficeDatabase({}, form(good))).rejects.toThrow("Redirect /");
    expect(stubs.verify).toHaveBeenCalledWith(good);
    expect(stubs.save).toHaveBeenCalledWith(good);
    expect(stubs.forget).not.toHaveBeenCalled();
  });

  it("forgets the saved database and opens setup", async () => {
    await expect(forgetSavedDatabase()).rejects.toThrow("Redirect /setup");
    expect(stubs.forget).toHaveBeenCalledTimes(1);
  });
});
