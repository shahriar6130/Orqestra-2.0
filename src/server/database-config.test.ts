import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, it, vi } from "vitest";
import { saveOfficeDatabase } from "./database-config";

it("replaces the selected database without losing it when the next save fails", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "orqestra-db-config-"));
  vi.stubEnv("STORAGE_DIR", dir);
  const selected = path.join(dir, ".office-database");
  try {
    saveOfficeDatabase("postgresql://fixture@localhost:5432/first");
    saveOfficeDatabase("postgresql://fixture@localhost:5432/second");
    expect(readFileSync(selected, "utf8").trim()).toBe("postgresql://fixture@localhost:5432/second");
    writeFileSync(`${selected}.pending`, "simulate a blocked save");
    expect(() => saveOfficeDatabase("postgresql://fixture@localhost:5432/third")).toThrow();
    expect(readFileSync(selected, "utf8").trim()).toBe("postgresql://fixture@localhost:5432/second");
  } finally { vi.unstubAllEnvs(); rmSync(dir, { recursive: true, force: true }); }
});
