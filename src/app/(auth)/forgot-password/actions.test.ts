import { beforeEach, describe, expect, it, vi } from "vitest";

const deps = vi.hoisted(() => ({ find: vi.fn(), token: vi.fn(), mail: vi.fn(), emit: vi.fn(), log: vi.fn(), hit: vi.fn() }));
vi.mock("@/server/db", () => ({ dbForWorkspace: () => ({ user: { findUnique: deps.find } }) }));
vi.mock("@/server/auth-tokens", () => ({ createLoginToken: deps.token, LoginTokenUnavailable: class extends Error {}, TOKEN_HOURS: { RESET: 2 } }));
vi.mock("@/server/mail", () => ({ sendMail: deps.mail }));
vi.mock("@/server/events", () => ({ emit: deps.emit }));
vi.mock("@/server/platform/logbook", () => ({ recordLogbookEvent: deps.log }));
vi.mock("@/server/org/setup", () => ({ isSetupComplete: async () => true }));
vi.mock("@/server/throttle", () => ({ actionIp: async () => "127.0.0.1", ipKey: (x: string) => x, emailKey: (x: string) => x, heavyActionThrottle: { hit: deps.hit } }));
vi.mock("next/navigation", () => ({ redirect: (p: string) => { throw new Error(`Redirect ${p}`); } }));

import { requestPasswordReset } from "./actions";
const form = (email: string) => { const fd = new FormData(); fd.set("email", email); return fd; };

describe("forgot password (issue #10)", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("BREVO_API_KEY", "xkeysib-test-key-1234567890");
    deps.hit.mockReturnValue({ allowed: true });
    deps.token.mockResolvedValue({ link: "https://orq.test/set-password?token=t" });
    deps.mail.mockResolvedValue({ sent: true });
    deps.emit.mockResolvedValue(undefined);
  });

  it("emails a reset link to an active account's company address", async () => {
    deps.find.mockResolvedValue({ id: "u1", active: true, onboardingPending: false, passwordHash: "h" });
    expect(await requestPasswordReset({}, form(" Member@Company.Test "))).toEqual({ sent: true });
    expect(deps.token).toHaveBeenCalledWith("RESET", "u1");
    expect(deps.mail.mock.calls[0][0]).toBe("member@company.test");
  });

  it("gives the same answer for unknown, pending and inactive accounts and sends nothing", async () => {
    for (const user of [null, { id: "u2", active: false, onboardingPending: true, passwordHash: null }, { id: "u3", active: false, onboardingPending: false, passwordHash: "h" }]) {
      deps.find.mockResolvedValue(user);
      expect(await requestPasswordReset({}, form("someone@company.test"))).toEqual({ sent: true });
    }
    expect(deps.token).not.toHaveBeenCalled();
    expect(deps.mail).not.toHaveBeenCalled();
  });

  it("without an email service stores the link in the local outbox and still answers the same way (issue #32)", async () => {
    vi.stubEnv("BREVO_API_KEY", "");
    vi.stubEnv("STORAGE_DIR", "/nonexistent-orqestra-test");
    deps.find.mockResolvedValue({ id: "u1", active: true, onboardingPending: false, passwordHash: "h" });
    deps.mail.mockResolvedValue({ sent: false, stored: true, reason: "No email service is set up." });
    expect(await requestPasswordReset({}, form("member@company.test"))).toEqual({ sent: true, outbox: true });
    expect(deps.mail.mock.calls[0][3]).toEqual({ outbox: true });
  });

  it("rejects malformed input and throttles repeated requests", async () => {
    expect((await requestPasswordReset({}, form("not-an-email"))).error).toMatch(/Enter the email/);
    deps.hit.mockReturnValue({ allowed: false });
    expect((await requestPasswordReset({}, form("member@company.test"))).error).toMatch(/Too many/);
    expect(deps.find).not.toHaveBeenCalled();
  });
});
