import { describe, expect, it } from "vitest";
import { assignableRoles, can, canSee, homeForRole, ROLES } from "./roles";

describe("three-tier workspace", () => {
  it("exposes three account roles and routes employees to their portal", () => {
    expect(ROLES).toEqual(["SUPER_ADMIN", "ADMIN", "EMPLOYEE"]);
    expect(homeForRole("EMPLOYEE")).toBe("/portal");
    expect(homeForRole("ADMIN")).toBe("/dashboard");
  });
  it("protects the platform from HR admins", () => {
    for (const section of ["audit", "logbook"] as const) {
      expect(canSee(section, "ADMIN")).toBe(false);
      expect(canSee(section, "SUPER_ADMIN")).toBe(true);
    }
    expect(can("data.manage", "ADMIN")).toBe(false);
    expect(can("agents.integrations", "ADMIN")).toBe(false);
    // Issue #52: HR admins now build agents; a different admin must still approve each one.
    expect(canSee("agents", "ADMIN")).toBe(true);
    expect(assignableRoles("ADMIN")).toEqual([]);
  });
  it("gives super admins the same HR permissions without giving employees access", () => {
    for (const permission of ["hiring.manage", "employees.manage", "attendance.view_team"] as const) {
      expect(can(permission, "SUPER_ADMIN")).toBe(true);
      expect(can(permission, "ADMIN")).toBe(true);
      expect(can(permission, "EMPLOYEE")).toBe(false);
    }
  });
});
