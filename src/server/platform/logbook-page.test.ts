import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import LogbookPage from "@/app/(app)/logbook/system/page";

const { findMany, getSignedInUser } = vi.hoisted(() => ({ findMany: vi.fn(), getSignedInUser: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ connection: vi.fn() }));
vi.mock("@/server/db", () => ({ dbForWorkspace: () => ({ event: { findMany } }) }));
vi.mock("@/server/current-user", () => ({ getSignedInUser }));
vi.mock("@/components/ui/NoAccess", () => ({ NoAccess: () => "No access" }));

beforeEach(() => vi.resetAllMocks());

describe("/logbook/system", () => {
  it.each([undefined, "EMPLOYEE", "ADMIN"])("shows no access to %s on direct navigation", async (role) => {
    getSignedInUser.mockResolvedValue(role ? { id: "viewer", role, locale: "en" } : null);
    const screen = await LogbookPage({ searchParams: Promise.resolve({}) });
    expect(renderToStaticMarkup(screen)).toBe("No access");
    expect(findMany).not.toHaveBeenCalled();
  });

  it("shows a diagnostic reference without rendering metadata", async () => {
    getSignedInUser.mockResolvedValue({ id: "viewer", role: "SUPER_ADMIN", locale: "en" });
    findMany.mockResolvedValue([{
      at: new Date(), verb: "logbook.invite.delivery_failed",
      subjectId: "LB-2f5dab4e-fde5-4ec0-8150-ba94ef67d99e", meta: { token: "DO-NOT-RENDER" },
    }]);
    const html = renderToStaticMarkup(await LogbookPage({ searchParams: Promise.resolve({ severity: "error" }) }));
    expect(html).toContain("LB-2f5dab4e-fde5-4ec0-8150-ba94ef67d99e");
    expect(html).toContain("invite.delivery_failed");
    expect(html).not.toContain("DO-NOT-RENDER");
  });

  it("shows a safe message when reading diagnostics fails", async () => {
    getSignedInUser.mockResolvedValue({ id: "viewer", role: "SUPER_ADMIN", locale: "en" });
    findMany.mockRejectedValue(new Error("postgres://DO-NOT-RENDER"));
    const html = renderToStaticMarkup(await LogbookPage({ searchParams: Promise.resolve({}) }));
    expect(html).toContain("Logbook unavailable");
    expect(html).not.toContain("DO-NOT-RENDER");
  });
});
