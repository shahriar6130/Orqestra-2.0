import { afterEach, describe, expect, it, vi } from "vitest";

const settings = vi.hoisted(() => ({ saved: null as string | null }));
vi.mock("@/server/blobstore", () => ({
  primeSettings: async () => {},
  readSetting: () => settings.saved,
  writeSetting: async (_key: string, value: string) => { settings.saved = value; },
  removeSetting: async () => { settings.saved = null; },
}));
import { parsePortalOrigin, publicPortalBase, savePortalOrigin } from "./public-portal-url";

afterEach(() => { settings.saved = null; vi.unstubAllEnvs(); });

describe("candidate portal address", () => {
  it("accepts HTTPS origins and local HTTP, without credentials, paths, queries or fragments", () => {
    expect(parsePortalOrigin("https://Jobs.Example.com/")).toBe("https://jobs.example.com");
    expect(parsePortalOrigin("http://127.0.0.1:3000")).toBe("http://127.0.0.1:3000");
    expect(parsePortalOrigin("http://localhost:3000")).toBe("http://localhost:3000");
    for (const value of ["http://example.com", "https://user:password@example.com", "https://example.com/jobs", "https://example.com/?x=1", "https://example.com/#x", "https://example.com\n.evil.com"]) expect(parsePortalOrigin(value), value).toBeNull();
  });

  it("saves and restores the server default", async () => {
    vi.stubEnv("APP_URL", "http://localhost:3000");
    vi.stubEnv("WORK_HOST", ""); vi.stubEnv("PUBLIC_HOST", "");
    expect(await publicPortalBase()).toBe("http://localhost:3000");
    await savePortalOrigin("https://jobs.example.com/");
    expect(await publicPortalBase()).toBe("https://jobs.example.com");
    await savePortalOrigin("");
    expect(await publicPortalBase()).toBe("http://localhost:3000");
  });

  it("refuses a different host when the server uses two-host routing", async () => {
    vi.stubEnv("WORK_HOST", "work.example.com"); vi.stubEnv("PUBLIC_HOST", "jobs.example.com");
    await expect(savePortalOrigin("https://other.example.com")).rejects.toThrow(/public host/);
    await savePortalOrigin("https://jobs.example.com");
    expect(await publicPortalBase()).toBe("https://jobs.example.com");
  });
});
