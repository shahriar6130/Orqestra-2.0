import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { submitSetup } from "./actions";

const stubs = vi.hoisted(() => ({ complete: vi.fn(), ready: vi.fn(), start: vi.fn(), workspace: vi.fn(), saveAi: vi.fn() }));
vi.mock("@/server/org/setup", () => ({
  completeSetup: stubs.complete, isSetupComplete: stubs.ready,
  SetupError: class extends Error { constructor(message: string, readonly alreadyComplete = false) { super(message); } },
}));
vi.mock("@/server/office-bootstrap", async (original) => ({ ...await original<typeof import("@/server/office-bootstrap")>(), isLocalSetup: vi.fn(async () => false) }));
vi.mock("@/server/session", () => ({ startSession: stubs.start }));
vi.mock("@/server/workspace", () => ({ setWorkspace: stubs.workspace }));
vi.mock("@/server/ai-settings", async (original) => ({ ...await original<typeof import("@/server/ai-settings")>(), saveAiSettings: stubs.saveAi }));
vi.mock("next/navigation", () => ({ redirect: (path: string) => { throw new Error(`Redirect ${path}`); } }));

const configured = "postgresql://boot:testing-only@localhost/orq_setup_fixture";
function form(databaseUrl = configured) {
  const fd = new FormData();
  for (const [k, v] of Object.entries({ databaseUrl, aiProvider: "http", aiUrl: "https://api.openai.com/v1", aiModel: "test", name: "Test company", workStart: "09:30", ownerName: "Setup operator", ownerEmail: "operator@example.test", password: "test-company-long-pass", confirmPassword: "test-company-long-pass" })) fd.set(k, v);
  return fd;
}

describe("first company setup action", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("DATABASE_URL", configured);
    stubs.ready.mockResolvedValue(false);
    stubs.complete.mockResolvedValue({ ownerId: "owner", adminEmployeeId: null });
    stubs.start.mockResolvedValue(undefined);
    stubs.saveAi.mockResolvedValue(undefined);
  });
  afterEach(() => vi.unstubAllEnvs());

  it("ignores browser database overrides on a hosted installation", async () => {
    const supplied = "postgresql://other:wrong@127.0.0.1/not-the-app";
    await expect(submitSetup({}, form(supplied))).rejects.toThrow("Redirect /dashboard");
    expect(stubs.complete).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(stubs.complete.mock.calls)).not.toContain(supplied);
  });
  it("passes only the AI settings to company creation and signs in the Super Admin", async () => {
    await expect(submitSetup({}, form())).rejects.toThrow("Redirect /dashboard");
    expect(stubs.complete).toHaveBeenCalledWith(expect.objectContaining({ name: "Test company" }), null, { aiProvider: "http", aiUrl: "https://api.openai.com/v1", aiModel: "test" });
    expect(JSON.stringify(stubs.complete.mock.calls)).not.toContain(configured);
    expect(stubs.start).toHaveBeenCalledWith({ id: "owner", role: "SUPER_ADMIN", locale: "en", authVersion: 0 });
  });

  // Issue #15: a completed company must never leave the founder looping inside the wizard.
  it("sends a submit after setup is complete to Super Admin sign-in", async () => {
    stubs.ready.mockResolvedValue(true);
    await expect(submitSetup({}, form())).rejects.toThrow("Redirect /super-admin?setup=complete");
    expect(stubs.complete).not.toHaveBeenCalled();
  });

  it("sends a submit that loses the race to another tab to Super Admin sign-in", async () => {
    const { SetupError } = await import("@/server/org/setup");
    stubs.complete.mockRejectedValue(new SetupError("Setup is already complete.", true));
    await expect(submitSetup({}, form())).rejects.toThrow("Redirect /super-admin?setup=complete");
    expect(stubs.start).not.toHaveBeenCalled();
  });

  it("does not report a failure when the company is saved but the first session cannot start", async () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    stubs.start.mockRejectedValue(new Error("Unknown argument `authVersion`"));
    await expect(submitSetup({}, form())).rejects.toThrow("Redirect /super-admin?setup=done");
    expect(stubs.complete).toHaveBeenCalledTimes(1);
    quiet.mockRestore();
  });

  it("still reports other setup errors on the form", async () => {
    const { SetupError } = await import("@/server/org/setup");
    stubs.complete.mockRejectedValue(new SetupError("The logo must be 2 MB or smaller."));
    await expect(submitSetup({}, form())).resolves.toEqual({ error: "The logo must be 2 MB or smaller." });
  });
});
