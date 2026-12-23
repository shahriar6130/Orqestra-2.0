// The application account hierarchy. Match Prisma's Role enum.
export const ROLES = ["SUPER_ADMIN", "ADMIN", "EMPLOYEE"] as const;
export type RoleName = (typeof ROLES)[number];
export const ADMIN_ROLES = ["SUPER_ADMIN", "ADMIN"] as const;
const PLATFORM = ["SUPER_ADMIN"] as const;
const SIGNED_IN = ROLES;

export const isRole = (value: unknown): value is RoleName => ROLES.some((role) => role === value);
export function homeForRole(role: RoleName): "/portal" | "/dashboard" {
  return role === "EMPLOYEE" ? "/portal" : "/dashboard";
}

export const NAV_ACCESS = {
  dashboard: ADMIN_ROLES, employees: ADMIN_ROLES, departments: ADMIN_ROLES,
  attendance: SIGNED_IN, leave: SIGNED_IN, portal: SIGNED_IN, exit: SIGNED_IN, inbox: SIGNED_IN,
  team_attendance: ADMIN_ROLES, team_leave: ADMIN_ROLES, hiring: ADMIN_ROLES,
  agents: ADMIN_ROLES, reports: ADMIN_ROLES, announcements: SIGNED_IN, assistant: SIGNED_IN, files: SIGNED_IN, projects: SIGNED_IN, salary: SIGNED_IN, task_monitor: ADMIN_ROLES, settings: ADMIN_ROLES, audit: PLATFORM, logbook: PLATFORM,
} as const satisfies Record<string, readonly RoleName[]>;

export function canSee(section: keyof typeof NAV_ACCESS, role: RoleName | undefined): boolean {
  return isRole(role) && (NAV_ACCESS[section] as readonly RoleName[]).includes(role);
}

export const PERMISSIONS = {
  "employees.list_all": ADMIN_ROLES,
  "employees.list_reports": ADMIN_ROLES,
  "employees.manage": ADMIN_ROLES,
  "users.invite": PLATFORM,
  "users.deactivate": PLATFORM,
  "users.assign_admin": PLATFORM,
  "settings.edit": ADMIN_ROLES,
  "audit.view": PLATFORM,
  "logbook.view": PLATFORM,
  "tasks.work": SIGNED_IN,
  "tasks.monitor": ADMIN_ROLES,
  "projects.work": SIGNED_IN,
  "projects.oversee": ADMIN_ROLES,
  "salary.manage": ADMIN_ROLES,
  "salary.approve": ["SUPER_ADMIN"],
  "announcements.publish": ADMIN_ROLES,
  "announcements.submit": SIGNED_IN,
  "files.share": SIGNED_IN,
  "agents.manage": ADMIN_ROLES,
  "agents.integrations": PLATFORM,
  "attendance.check_in": SIGNED_IN,
  "attendance.view_team": ADMIN_ROLES,
  "hiring.manage": ADMIN_ROLES,
  "leave.request": SIGNED_IN,
  "leave.decide": ADMIN_ROLES,
  "leave.view_all": ADMIN_ROLES,
  "exit.manage": ADMIN_ROLES,
  "exit.view": SIGNED_IN,
  "data.manage": PLATFORM,
} as const satisfies Record<string, readonly RoleName[]>;

export type Permission = keyof typeof PERMISSIONS;
export function can(permission: Permission, role: RoleName | undefined): boolean {
  return isRole(role) && (PERMISSIONS[permission] as readonly RoleName[]).includes(role);
}
export function rolesFor(permission: Permission): RoleName[] {
  return [...PERMISSIONS[permission]];
}

/** Only a Super Admin can issue company logins or assign account roles. */
export function assignableRoles(actor: RoleName | undefined): RoleName[] {
  return actor === "SUPER_ADMIN" ? [...ROLES] : [];
}
