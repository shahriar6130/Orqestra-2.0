import { describe, expect, it } from "vitest";
import { assignableRoles, can, PERMISSIONS, ROLES, rolesFor, type Permission } from "@/lib/roles";
import { createThrottle, MAX_FAILURES, WINDOW_MS } from "@/server/throttle";

describe("permissions matrix", () => {
  const expectAllowed: Record<Permission, string[]> = {
    "employees.list_all": ["SUPER_ADMIN", "ADMIN"],
    "employees.list_reports": ["SUPER_ADMIN", "ADMIN"],
    "employees.manage": ["SUPER_ADMIN", "ADMIN"],
    "users.invite": ["SUPER_ADMIN"],
    "users.deactivate": ["SUPER_ADMIN"],
    "users.assign_admin": ["SUPER_ADMIN"],
    "settings.edit": ["SUPER_ADMIN", "ADMIN"],
    "audit.view": ["SUPER_ADMIN"],
    "logbook.view": ["SUPER_ADMIN"],
    "tasks.work": ["SUPER_ADMIN", "ADMIN", "EMPLOYEE"],
    "tasks.monitor": ["SUPER_ADMIN", "ADMIN"],
    "projects.work": ["SUPER_ADMIN", "ADMIN", "EMPLOYEE"],
    "projects.oversee": ["SUPER_ADMIN", "ADMIN"],
    "salary.manage": ["SUPER_ADMIN", "ADMIN"],
    "salary.approve": ["SUPER_ADMIN"],
    "announcements.publish": ["SUPER_ADMIN", "ADMIN"],
    "announcements.submit": ["SUPER_ADMIN", "ADMIN", "EMPLOYEE"],
    "files.share": ["SUPER_ADMIN", "ADMIN", "EMPLOYEE"],
    "agents.manage": ["SUPER_ADMIN", "ADMIN"],
    "agents.integrations": ["SUPER_ADMIN"],
    "attendance.check_in": [...ROLES],
    "attendance.view_team": ["SUPER_ADMIN", "ADMIN"],
    "hiring.manage": ["SUPER_ADMIN", "ADMIN"],
    "leave.request": [...ROLES],
    "leave.decide": ["SUPER_ADMIN", "ADMIN"],
    "leave.view_all": ["SUPER_ADMIN", "ADMIN"],
    "exit.manage": ["SUPER_ADMIN", "ADMIN"],
    "exit.view": [...ROLES],
    "data.manage": ["SUPER_ADMIN"],
  };

  it("matches the table for every role and permission", () => {
    for (const perm of Object.keys(PERMISSIONS) as Permission[]) {
      const allowed = ROLES.filter((r) => can(perm, r));
      expect(allowed.sort()).toEqual([...expectAllowed[perm]].sort());
    }
  });

  it("allows nothing when signed out", () => {
    for (const perm of Object.keys(PERMISSIONS) as Permission[]) expect(can(perm, undefined)).toBe(false);
  });

  it("passes explicit role lists to the guard", () => {
    expect(rolesFor("attendance.check_in")).toEqual(ROLES);
    expect(rolesFor("settings.edit")).toEqual(["SUPER_ADMIN", "ADMIN"]);
  });

  it("only lets Super Admin assign account roles", () => {
    expect(assignableRoles("SUPER_ADMIN")).toEqual(ROLES);
    expect(assignableRoles("ADMIN")).toEqual([]);
    expect(assignableRoles("EMPLOYEE")).toEqual([]);
  });
});

describe("sign-in throttle (FR-M1-05)", () => {
  it("refuses the sixth attempt inside the window", () => {
    let t = 1_000_000;
    const th = createThrottle(() => t);
    for (let i = 0; i < MAX_FAILURES; i++) {
      expect(th.blocked("email:a@b.c")).toBe(false);
      th.fail("email:a@b.c");
      t += 1000;
    }
    expect(th.blocked("email:a@b.c")).toBe(true);
  });

  it("lets the person try again after the window passes", () => {
    let t = 0;
    const th = createThrottle(() => t);
    for (let i = 0; i < MAX_FAILURES; i++) th.fail("k");
    expect(th.blocked("k")).toBe(true);
    t += WINDOW_MS + 1;
    expect(th.blocked("k")).toBe(false);
  });

  it("counts each key on its own and clears after a good sign-in", () => {
    const th = createThrottle(() => 0);
    for (let i = 0; i < MAX_FAILURES; i++) th.fail("ip:1.2.3.4");
    expect(th.blocked("ip:1.2.3.4")).toBe(true);
    expect(th.blocked("email:other@x.y")).toBe(false);
    th.clear("ip:1.2.3.4");
    expect(th.blocked("ip:1.2.3.4")).toBe(false);
  });
});
