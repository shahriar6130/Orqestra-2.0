import { mkdtempSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ownSecrets } from "./own-secrets";

let dir: string;
beforeEach(() => { dir = mkdtempSync(path.join(tmpdir(), "orq-secrets-")); vi.stubEnv("STORAGE_DIR", dir); vi.stubEnv("VERCEL", ""); vi.stubEnv("STORAGE_DRIVER", "local"); });
afterEach(() => vi.unstubAllEnvs());

describe("secrets the installation makes for itself", () => {
  it("creates long random values once, private to the owner, and keeps them across restarts", () => {
    const a = ownSecrets();
    expect(a.AUTH_SECRET).toHaveLength(64); expect(a.CRON_SECRET).toHaveLength(48);
    expect(statSync(path.join(dir, ".secrets.json")).mode & 0o777).toBe(0o600);
    expect(ownSecrets()).toEqual(a);
  });
  it("replaces a damaged or too-short file instead of failing", () => {
    writeFileSync(path.join(dir, ".secrets.json"), JSON.stringify({ AUTH_SECRET: "short", CRON_SECRET: "x" }));
    const a = ownSecrets();
    expect(a.AUTH_SECRET).toHaveLength(64);
    expect(JSON.parse(readFileSync(path.join(dir, ".secrets.json"), "utf8"))).toEqual(a);
    writeFileSync(path.join(dir, ".secrets.json"), "{not json");
    expect(ownSecrets().CRON_SECRET).toHaveLength(48);
  });
  it("does nothing on Vercel or with database storage, where the disk does not last", () => {
    vi.stubEnv("VERCEL", "1"); expect(ownSecrets()).toEqual({});
    vi.stubEnv("VERCEL", ""); vi.stubEnv("STORAGE_DRIVER", "db"); expect(ownSecrets()).toEqual({});
  });
});
