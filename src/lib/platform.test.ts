import { describe, expect, it } from "vitest";
import { canSee, NAV_ACCESS } from "@/lib/roles";
import { t } from "@/lib/i18n";
import { DEFAULT_POLICY } from "@/lib/hr-policy";
import { getEnv, envSchema } from "@/env";
import { requireRole, Forbidden } from "@/server/guard";

describe("roles", () => {
  it("lets only Owner and Admin see Settings and Reports", () => {
    expect(canSee("settings", "SUPER_ADMIN")).toBe(true);
    expect(canSee("settings", "ADMIN")).toBe(true);
    expect(canSee("settings", "EMPLOYEE")).toBe(false);
    expect(canSee("reports", "EMPLOYEE")).toBe(false);
  });

  it("shows nothing to a user without a role", () => {
    expect(canSee("dashboard", undefined)).toBe(false);
  });

  it("lets any signed-in role see the open navigation items", () => {
    expect(NAV_ACCESS.portal).toEqual(["SUPER_ADMIN", "ADMIN", "EMPLOYEE"]);
    expect(canSee("leave", "EMPLOYEE")).toBe(true);
  });
});

describe("policy defaults (Plan 6.1)", () => {
  it("uses Asia/Dhaka and a Friday and Saturday weekend", () => {
    expect(DEFAULT_POLICY.timezone).toBe("Asia/Dhaka");
    expect(DEFAULT_POLICY.weekendDays).toEqual([5, 6]);
    expect(DEFAULT_POLICY.workStart).toBe("09:30");
    expect(DEFAULT_POLICY.graceMinutes).toBe(15);
  });
});

describe("i18n", () => {
  it("returns the English label", () => {
    expect(t("nav.leave")).toBe("Leave");
  });

  it("returns the Bangla label when asked", () => {
    expect(t("nav.leave", "bn")).toBe("ছুটি");
  });

  it("falls back to the key for an unknown key", () => {
    expect(t("nav.does_not_exist")).toBe("nav.does_not_exist");
  });
});

describe("environment (Plan 5.3)", () => {
  it("refuses to start with missing values and names them", () => {
    const parsed = envSchema.safeParse({});
    expect(parsed.success).toBe(false);
    const names = parsed.success ? [] : parsed.error.issues.map((i) => i.path.join("."));
    expect(names).toContain("DATABASE_URL");
    expect(names).toContain("CRON_SECRET");
  });

  it("defaults the AI provider to mock", () => {
    const parsed = envSchema.parse({
      DATABASE_URL: "postgresql://u:p@localhost:5432/db",
      AUTH_SECRET: "x".repeat(32),
      CRON_SECRET: "y".repeat(24),
      APP_URL: "http://localhost:3000",
    });
    expect(parsed.AI_PROVIDER).toBe("mock");
    expect(parsed.STORAGE_DRIVER).toBe("local");
  });

  it("getEnv throws a readable error when the environment is incomplete", () => {
    const saved = { ...process.env };
    for (const k of Object.keys(envSchema.shape)) delete process.env[k];
    expect(() => getEnv()).toThrow(/Missing or invalid environment/);
    process.env = saved;
  });
});

describe("guard (Plan 5.3)", () => {
  it("throws Forbidden while signed out", async () => {
    await expect(requireRole()).rejects.toBeInstanceOf(Forbidden);
  });
});

describe("Prisma client generation (issues #11, #16)", () => {
  // Prisma 7 does not generate its client on install. Every entry point that runs the app must
  // regenerate it, or a client from an older schema fails at runtime (e.g. sign-in on authVersion).
  it("regenerates the client on install, dev and build", async () => {
    const { readFileSync } = await import("node:fs");
    const scripts = JSON.parse(readFileSync("package.json", "utf8")).scripts as Record<string, string>;
    expect(scripts.postinstall).toMatch(/\bprisma generate\b/);
    expect(scripts.predev).toMatch(/\bprisma generate\b/);
    expect(scripts.build).toMatch(/^prisma generate && /);
  });

  it("regenerates the client before the Tauri launcher starts Next", async () => {
    const { readFileSync } = await import("node:fs");
    const launcher = readFileSync("scripts/dev-server.mjs", "utf8");
    const generate = launcher.indexOf('["prisma", "generate"]');
    expect(generate).toBeGreaterThan(-1);
    expect(generate).toBeLessThan(launcher.indexOf('["next", "build"]'));
    expect(generate).toBeLessThan(launcher.indexOf('["next", run,'));
  });

  it("starts the desktop web app in fast production mode once set up, and in development for the first setup", async () => {
    const { readFileSync } = await import("node:fs");
    const launcher = readFileSync("scripts/dev-server.mjs", "utf8");
    expect(launcher).toContain(".office-database");
    expect(launcher).toMatch(/setupDone \? "prod" : "dev"/);
    expect(launcher).toContain('["next", "build"]');
  });

  it("starts the Tauri web app as a local installation (issues #8, #12)", async () => {
    const { readFileSync } = await import("node:fs");
    expect(readFileSync("scripts/dev-server.mjs", "utf8")).toMatch(/ORQESTRA_LOCAL_SETUP: process\.env\.ORQESTRA_LOCAL_SETUP \?\? "1"/);
  });
});
