import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

describe("sealed settings files", () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "orq-sealed-"));
  const prev = { dir: process.env.STORAGE_DIR, secret: process.env.AUTH_SECRET, driver: process.env.STORAGE_DRIVER };
  beforeAll(() => { process.env.STORAGE_DIR = dir; process.env.AUTH_SECRET = "a-long-enough-secret-for-tests-0123456789"; delete process.env.STORAGE_DRIVER; });
  afterAll(() => { process.env.STORAGE_DIR = prev.dir; process.env.AUTH_SECRET = prev.secret; if (prev.driver) process.env.STORAGE_DRIVER = prev.driver; });

  it("writes the AI settings encrypted and reads them back plain", async () => {
    const { readSetting, writeSetting } = await import("./blobstore");
    await writeSetting(".ai-settings.json", '{"token":"sk-secret"}');
    expect(readFileSync(path.join(dir, ".ai-settings.json"), "utf8")).not.toContain("sk-secret");
    expect(readSetting(".ai-settings.json")).toBe('{"token":"sk-secret"}');
  });
  it("encrypts an older plain file the first time it is seen, and leaves other settings plain", async () => {
    const { primeSettings, readSetting, writeSetting } = await import("./blobstore");
    writeFileSync(path.join(dir, ".ftp-settings.json"), '{"pass":"hunter2"}');
    await primeSettings(true);
    expect(readFileSync(path.join(dir, ".ftp-settings.json"), "utf8")).not.toContain("hunter2");
    expect(readSetting(".ftp-settings.json")).toBe('{"pass":"hunter2"}');
    await writeSetting(".interview-settings.json", '{"voice":true}');
    expect(readFileSync(path.join(dir, ".interview-settings.json"), "utf8")).toBe('{"voice":true}');
  });
});
