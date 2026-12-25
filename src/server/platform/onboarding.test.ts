import { beforeEach, describe, expect, it, vi } from "vitest";
import { createEmployee, resendInvite, setActive } from "@/server/hr/employees";

const deps = vi.hoisted(() => ({
  db: { $transaction: vi.fn(), user: { findUnique: vi.fn() }, employee: { findUnique: vi.fn() } },
  tx: { user: { create: vi.fn(), findUnique: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
    employee: { create: vi.fn() }, application: { findUnique: vi.fn() }, loginToken: { updateMany: vi.fn() }, authSession: { updateMany: vi.fn() } },
  role: vi.fn(), token: vi.fn(), mail: vi.fn(), log: vi.fn(),
}));
vi.mock("@/server/db", () => ({ db: deps.db }));
vi.mock("@/server/auth-tokens", () => ({ createLoginToken: deps.token, LoginTokenUnavailable: class extends Error {}, TOKEN_HOURS: { INVITE: 72, RESET: 2 } }));
vi.mock("@/server/guard", () => ({ requireRole: deps.role }));
vi.mock("@/env", () => ({ getEnv: () => ({ APP_URL: "https://orqestra.test" }) }));
vi.mock("@/server/events", () => ({ emit: vi.fn() }));
vi.mock("@/server/mail", () => ({ sendMail: deps.mail }));
vi.mock("@/server/platform/logbook", () => ({ recordLogbookEvent: deps.log }));

const input = {
  email: " New.Hire@Company.Test ", onboardingEmail: " Reachable@Personal.Test ",
  onboardingContactConfirmed: true, mailboxConfirmed: true, name: "New Hire", title: "Engineer",
  role: "EMPLOYEE" as const, startDate: "2026-12-24",
};
const link = "https://orqestra.test/set-password?token=temporary";

beforeEach(() => {
  vi.resetAllMocks();
  deps.role.mockResolvedValue({ id: "admin", role: "SUPER_ADMIN" });
  deps.db.$transaction.mockImplementation(async (fn) => fn(deps.tx));
  deps.db.user.findUnique.mockResolvedValue(null);
  deps.tx.user.create.mockResolvedValue({ id: "new-user" });
  deps.tx.employee.create.mockResolvedValue({ id: "employee", userId: "new-user" });
  deps.token.mockResolvedValue({ link });
  deps.mail.mockResolvedValue({ sent: true });
  deps.log.mockResolvedValue("LB-safe-reference");
});

describe("company account provisioning", () => {
  it("tells the new person where to sign in (issue #28)", async () => {
    deps.db.user.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({ role: "EMPLOYEE" });
    await createEmployee(input);
    expect(deps.mail.mock.calls[0][2]).toMatch(/Afterwards, sign in at https?:\/\/\S+\/employee with new\.hire@company\.test/);
  });

  it("creates an inactive, passwordless account and sends activation to the verified contact", async () => {
    await expect(createEmployee(input)).resolves.toMatchObject({ id: "employee", emailed: true });
    expect(deps.role).toHaveBeenCalledWith("SUPER_ADMIN");
    expect(deps.tx.user.create).toHaveBeenCalledWith({ data: {
      email: "new.hire@company.test", name: "New Hire", role: "EMPLOYEE", active: false,
      onboardingEmail: "reachable@personal.test", onboardingPending: true, onboardingApplicationId: null,
    } });
    expect(deps.token).toHaveBeenCalledWith("INVITE", "new-user");
    expect(deps.mail).toHaveBeenCalledWith("reachable@personal.test", expect.any(String), expect.stringContaining("new.hire@company.test"), { outbox: true });
    expect(deps.mail.mock.calls[0][2]).toContain(link);
    expect(deps.log.mock.calls).toEqual([["provisioning.account_created"], ["invite.delivered"]]);
  });

  it("requires explicit verification of the contact before writing anything", async () => {
    await expect(createEmployee({ ...input, onboardingContactConfirmed: false })).rejects.toThrow(/verify/i);
    expect(deps.tx.user.create).not.toHaveBeenCalled();
  });

  it("links a hired candidate to the newly issued Employee account", async () => {
    deps.tx.application.findUnique.mockResolvedValue({ candidate: { email: "reachable@personal.test" } });
    await expect(createEmployee({ ...input, onboardingApplicationId: "application" })).resolves.toMatchObject({ id: "employee" });
    expect(deps.tx.application.findUnique).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "application", stage: "HIRED" } }));
    expect(deps.tx.user.create).toHaveBeenCalledWith({ data: expect.objectContaining({ onboardingApplicationId: "application" }) });
  });

  it("rejects a missing or non-hired candidate without creating an account", async () => {
    deps.tx.application.findUnique.mockResolvedValue(null);
    await expect(createEmployee({ ...input, onboardingApplicationId: "application" })).rejects.toThrow(/hired/i);
    expect(deps.tx.user.create).not.toHaveBeenCalled();
  });

  it("does not link a hiring application to an HR Admin", async () => {
    await expect(createEmployee({ ...input, role: "ADMIN", onboardingApplicationId: "application" })).rejects.toThrow(/employee/i);
    expect(deps.tx.user.create).not.toHaveBeenCalled();
  });

  it("leaves the pending account available for resend when the email service rejects delivery", async () => {
    deps.mail.mockResolvedValue({ sent: false, reason: "Brevo did not accept the message: Sender is not valid" });
    await expect(createEmployee(input)).resolves.toEqual({ id: "employee", emailed: false, error: expect.stringContaining("LB-safe-reference") });
    expect(deps.log).toHaveBeenCalledWith("invite.delivery_failed");
  });

  it("resends activation to the stored contact instead of the company mailbox", async () => {
    deps.db.user.findUnique.mockResolvedValue({ email: "new.hire@company.test", onboardingEmail: "reachable@personal.test", active: false, onboardingPending: true });
    await expect(resendInvite("new-user")).resolves.toMatchObject({ emailed: true });
    expect(deps.token).toHaveBeenCalledWith("INVITE", "new-user");
    expect(deps.mail.mock.calls[0][0]).toBe("reachable@personal.test");
  });

  it("shows a password reset link on screen when no email service is set up (issue #23)", async () => {
    deps.db.user.findUnique.mockResolvedValue({ email: "member@company.test", onboardingEmail: null, active: true, onboardingPending: false });
    deps.mail.mockResolvedValue({ sent: false, reason: "No email service is set up." });
    await expect(resendInvite("member")).resolves.toEqual({ emailed: false, link });
    expect(deps.token).toHaveBeenCalledWith("RESET", "member");
  });

  it("still reports a failed reset delivery when the configured email service rejects it", async () => {
    deps.db.user.findUnique.mockResolvedValue({ email: "member@company.test", onboardingEmail: null, active: true, onboardingPending: false });
    deps.mail.mockResolvedValue({ sent: false, reason: "Brevo did not accept the message: Sender is not valid" });
    const out = await resendInvite("member");
    expect(out).toEqual({ emailed: false, error: expect.stringContaining("Email was not delivered") });
    expect(out).not.toHaveProperty("link");
  });

  it("does not send a link to an inactive, revoked account", async () => {
    deps.db.user.findUnique.mockResolvedValue({ email: "new.hire@company.test", active: false, onboardingPending: false });
    await expect(resendInvite("new-user")).rejects.toThrow(/inactive/i);
    expect(deps.token).not.toHaveBeenCalled();
    expect(deps.mail).not.toHaveBeenCalled();
  });

  it("revokes a pending account and its invites and resets together", async () => {
    deps.db.user.findUnique.mockResolvedValue({ role: "EMPLOYEE", onboardingPending: true });
    deps.tx.user.updateMany.mockResolvedValue({ count: 1 });
    await setActive("new-user", false);
    expect(deps.tx.user.updateMany).toHaveBeenCalledWith({ where: { id: "new-user", role: { not: "SUPER_ADMIN" } }, data: { active: false, onboardingPending: false, authVersion: { increment: 1 } } });
    expect(deps.tx.loginToken.updateMany).toHaveBeenCalledWith({
      where: { userId: "new-user", kind: { in: ["INVITE", "RESET"] }, usedAt: null }, data: { usedAt: expect.any(Date) },
    });
  });
});
