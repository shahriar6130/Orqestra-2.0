import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const rows = vi.hoisted(() => new Map<string, Buffer>());
vi.mock("@/server/db", () => ({
  db: {
    storedBlob: {
      upsert: async ({ where, create, update }: { where: { key: string }; create: { data: Buffer }; update: { data: Buffer } }) => { rows.set(where.key, rows.has(where.key) ? update.data : create.data); },
      findUnique: async ({ where }: { where: { key: string } }) => (rows.has(where.key) ? { data: rows.get(where.key) } : null),
      deleteMany: async ({ where }: { where: { key: string } }) => { rows.delete(where.key); },
      findMany: async ({ where }: { where: { key: { startsWith: string } } }) => [...rows].filter(([k]) => k.startsWith(where.key.startsWith)).map(([key, data]) => ({ key, data, updatedAt: new Date(1000) })),
    },
  },
}));

import { delBlob, getBlob, listBlobs, primeSettings, putBlob, readSetting, removeSetting, writeSetting } from "./blobstore";

let dir: string;
beforeEach(() => { rows.clear(); dir = mkdtempSync(path.join(tmpdir(), "orq-blob-")); vi.stubEnv("STORAGE_DIR", dir); });
afterEach(() => { vi.unstubAllEnvs(); rmSync(dir, { recursive: true, force: true }); delete (globalThis as { __orqSettings?: unknown }).__orqSettings; });

describe.each([["disk", ""], ["database", "db"]])("%s storage", (_name, driver) => {
  beforeEach(() => { vi.stubEnv("STORAGE_DRIVER", driver); });

  it("round-trips, lists and deletes files", async () => {
    await putBlob("hiring/a.pdf", Buffer.from("one"));
    await putBlob("hiring/b.pdf", Buffer.from("two"));
    expect(Buffer.from(await getBlob("hiring/a.pdf")).toString()).toBe("one");
    expect((await listBlobs("hiring")).map((b) => b.key).sort()).toEqual(["hiring/a.pdf", "hiring/b.pdf"]);
    await delBlob("hiring/a.pdf");
    await expect(getBlob("hiring/a.pdf")).rejects.toMatchObject({ code: "ENOENT" });
    await delBlob("hiring/a.pdf"); // deleting what is gone is fine
  });

  it("refuses keys that climb out", async () => {
    await expect(putBlob("../evil", Buffer.from("x"))).rejects.toThrow(/invalid/);
    await expect(getBlob("/etc/passwd")).rejects.toThrow(/invalid/);
  });

  it("keeps settings, readable synchronously once primed", async () => {
    expect(readSetting(".x.json")).toBeNull();
    await writeSetting(".x.json", "{\"a\":1}");
    await primeSettings(true);
    expect(readSetting(".x.json")).toBe("{\"a\":1}");
    await removeSetting(".x.json");
    await primeSettings(true);
    expect(readSetting(".x.json")).toBeNull();
  });
});
