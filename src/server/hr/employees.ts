// Employee and account writes and reads (Plan 6.2, FR-M1-03/04/06, FR-M2). Owner: Person A.

import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { wouldCreateLoop } from "@/lib/org-tree";
import { assignableRoles, isRole, ROLES, rolesFor, type RoleName } from "@/lib/roles";
import { ROLE_ENTRY } from "@/lib/role-entry";
import { getEnv } from "@/env";
import { db } from "@/server/db";
import { createLoginToken, LoginTokenUnavailable, TOKEN_HOURS, type TokenKind } from "@/server/auth-tokens";
import { emit } from "@/server/events";
import { requireRole } from "@/server/guard";
import { sendMail } from "@/server/mail";
import { NO_EMAIL_SERVICE } from "@/server/mail-settings";
import { recordLogbookEvent } from "@/server/platform/logbook";

export class EmployeeError extends Error {}

export const COMPANY_ACCOUNT_ROLES = ["EMPLOYEE", "ADMIN"] as const;

const email = (message: string) => z.string().trim().toLowerCase().max(254).pipe(z.email(message));
const Input = z.object({
  email: email("Enter a valid company email address."),
  onboardingEmail: email("Enter a valid onboarding contact email."),
  onboardingContactConfirmed: z.boolean().refine(Boolean, "Verify the onboarding contact before issuing the account."),
  mailboxConfirmed: z.boolean().refine(Boolean, "Confirm the company mailbox has been created before issuing the account."),
  onboardingApplicationId: z.string().min(1).max(128).optional(),
  name: z.string().trim().min(2, "Enter the full name").max(120),
  title: z.string().trim().min(2, "Enter a job title").max(120),
  departmentId: z.string().optional(),
  managerId: z.string().optional(),
  startDate: z.iso.date("Choose a valid start date."),
  role: z.enum(COMPANY_ACCOUNT_ROLES),
}).refine((v) => v.email !== v.onboardingEmail, { message: "Use a separate onboarding contact, not the new company email." })
  .refine((v) => !v.onboardingApplicationId || v.role === "EMPLOYEE", { message: "Only Employee accounts can be linked to a hired application." });
export type EmployeeInput = z.infer<typeof Input>;

type Delivery = { emailed: true } | { emailed: false; link?: string; error?: string };

function withReference(message: string, reference: string | null) {
  return reference ? `${message} Reference: ${reference}` : message;
}

async function audit(...args: Parameters<typeof emit>) {
  try {
    await emit(...args);
  } catch {
    await recordLogbookEvent("database.operation_failed");
  }
}

/** Creates a pending company identity and sends its one-time activation link. */
export async function createEmployee(input: EmployeeInput): Promise<{ id: string } & Delivery> {
  const actor = await requireRole(...rolesFor("users.invite"));
  const parsed = Input.safeParse(input);
  if (!parsed.success) throw new EmployeeError(parsed.error.issues[0]?.message ?? "Check the form.");
  const v = parsed.data;
  if (!assignableRoles(actor.role).includes(v.role)) throw new EmployeeError("You cannot give someone that role.");
  if (await db.user.findUnique({ where: { email: v.email }, select: { id: true } })) throw new EmployeeError("Someone with that email already exists.");
  if (v.managerId) {
    const mgr = await db.employee.findUnique({ where: { id: v.managerId }, select: { id: true } });
    if (!mgr) throw new EmployeeError("Choose a manager from the list.");
  }

  const emp = await db.$transaction((tx) => createEmployeeIn(tx, v)).catch(async (error: unknown) => {
    if (error instanceof EmployeeError) throw error;
    const reference = await recordLogbookEvent("provisioning.account_failed");
    const conflict = typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
    throw new EmployeeError(withReference(conflict
      ? "That company email or hiring application already has an account."
      : "The company account could not be created.", reference));
  });
  await recordLogbookEvent("provisioning.account_created");
  await audit(actor.id, "employee.created", "Employee", emp.id, { role: v.role });
  return { id: emp.id, ...await deliverCompanyLink(actor.id, emp.userId, "INVITE", v.email, v.onboardingEmail) };
}

export async function createEmployeeIn(
  client: Pick<Prisma.TransactionClient, "user" | "employee" | "application">,
  input: Omit<EmployeeInput, "onboardingEmail" | "onboardingContactConfirmed" | "mailboxConfirmed"> & { onboardingEmail?: string },
) {
  const v = input;
  if (v.onboardingApplicationId) {
    const application = await client.application.findUnique({
      where: { id: v.onboardingApplicationId, stage: "HIRED" },
      select: { candidate: { select: { email: true } } },
    });
    if (!application) throw new EmployeeError("Choose a hired application.");
    if (application.candidate.email.trim().toLowerCase() !== v.onboardingEmail) {
      throw new EmployeeError("The onboarding contact must match the selected candidate's email.");
    }
  }
  const user = await client.user.create({ data: {
    email: v.email, name: v.name, role: v.role, active: false,
    onboardingEmail: v.onboardingEmail ?? null, onboardingPending: true, onboardingApplicationId: v.onboardingApplicationId ?? null,
  } });
  return client.employee.create({
    data: {
      userId: user.id,
      title: v.title,
      departmentId: v.departmentId || null,
      managerId: v.managerId || null,
      startDate: new Date(`${v.startDate}T00:00:00Z`),
    },
  });
}

/** A limited list for the provisioning form; the write re-checks the stage. */
export async function listHiredOnboardingApplications() {
  await requireRole(...rolesFor("users.invite"));
  return db.application.findMany({
    where: { stage: "HIRED" }, orderBy: [{ stageChangedAt: "desc" }, { id: "asc" }], take: 100,
    select: { id: true, candidate: { select: { name: true, email: true } }, job: { select: { title: true } } },
  });
}

/** Import identity and employment fields while preserving account roles and credentials. */
export async function updateImportedEmployeeIn(
  client: Pick<Prisma.TransactionClient, "user" | "employee">,
  id: string,
  input: { name: string; title: string; departmentId: string | null; managerId: string | null; startDate: string },
) {
  const record = await client.employee.update({
    where: { id },
    data: {
      title: input.title, departmentId: input.departmentId, managerId: input.managerId,
      startDate: new Date(`${input.startDate}T00:00:00Z`),
    },
    select: { userId: true },
  });
  await client.user.update({ where: { id: record.userId }, data: { name: input.name } });
}

const Update = z.object({
  title: z.string().trim().min(2).max(120).optional(),
  departmentId: z.string().nullable().optional(),
  managerId: z.string().nullable().optional(),
  role: z.enum(ROLES).optional(),
});

export async function updateEmployee(id: string, raw: z.input<typeof Update>): Promise<void> {
  const actor = await requireRole(...rolesFor("employees.manage"));
  const v = Update.parse(raw);
  const emp = await db.employee.findUnique({ where: { id }, include: { user: { select: { role: true } } } });
  if (!emp) throw new EmployeeError("That person was not found.");
  if (emp.user.role === "SUPER_ADMIN" && actor.role !== "SUPER_ADMIN") throw new EmployeeError("Only a Super Admin can change a Super Admin's record.");

  if (v.managerId !== undefined && v.managerId !== null) {
    const all = await db.employee.findMany({ select: { id: true, managerId: true } });
    const map = new Map(all.map((e) => [e.id, e.managerId]));
    if (wouldCreateLoop(id, v.managerId, (x) => map.get(x))) throw new EmployeeError("That would make a loop in the reporting line.");
  }
  if (v.role) {
    if (emp.user.role === "SUPER_ADMIN") throw new EmployeeError("The Owner role cannot be changed.");
    if (!assignableRoles(actor.role).includes(v.role)) throw new EmployeeError("You cannot give someone that role.");
  }
  await db.$transaction([
    db.employee.update({ where: { id }, data: { title: v.title, departmentId: v.departmentId, managerId: v.managerId } }),
    ...(v.role && v.role !== emp.user.role ? [
      db.user.update({ where: { id: emp.userId }, data: { role: v.role, authVersion: { increment: 1 } } }),
      db.authSession.updateMany({ where: { userId: emp.userId, revokedAt: null }, data: { revokedAt: new Date() } }),
    ] : []),
  ]);
  await emit(actor.id, "employee.updated", "Employee", id, { fields: Object.keys(v) });
}

/** Deactivation revokes outstanding links without deleting the person's history. */
export async function setActive(userId: string, active: boolean): Promise<void> {
  const actor = await requireRole(...rolesFor("users.deactivate"));
  const user = await db.user.findUnique({ where: { id: userId }, select: { role: true } });
  if (!user) throw new EmployeeError("That person was not found.");
  if (user.role === "SUPER_ADMIN") throw new EmployeeError("A Super Admin cannot be deactivated here.");
  if (userId === actor.id) throw new EmployeeError("You cannot deactivate yourself.");
  await db.$transaction(async (tx) => {
    const changed = await tx.user.updateMany({
      where: {
        id: userId, role: { not: "SUPER_ADMIN" },
        ...(active ? {
          onboardingPending: false,
          OR: [{ onboardingEmail: null }, { passwordHash: { not: null } }],
          NOT: { employee: { is: { status: "EXITED" } } },
        } : {}),
      },
      data: { active, onboardingPending: false, authVersion: { increment: 1 } },
    });
    if (changed.count !== 1) throw new EmployeeError("Only previously activated, non-exited accounts can be reactivated here.");
    await tx.authSession.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
    if (!active) await tx.loginToken.updateMany({
      where: { userId, kind: { in: ["INVITE", "RESET"] }, usedAt: null }, data: { usedAt: new Date() },
    });
  });
  await emit(actor.id, active ? "user.reactivated" : "user.deactivated", "User", userId);
}

async function deliverCompanyLink(actorId: string, userId: string, kind: TokenKind, companyEmail: string, recipient: string): Promise<Delivery> {
  const invite = kind === "INVITE";
  try {
    const { link } = await createLoginToken(kind, userId);
    await audit(actorId, invite ? "user.invited" : "user.reset_requested", "User", userId);
    // Issue #28: the mail also says where to sign in afterwards (the person's role entrance).
    const role = (await db.user.findUnique({ where: { id: userId }, select: { role: true } }))?.role;
    const signIn = isRole(role) ? `${getEnv().APP_URL.replace(/\/$/, "")}${ROLE_ENTRY[role].href}` : null;
    const mail = await sendMail(recipient, invite ? "Activate your Orqestra account" : "Reset your Orqestra password",
      `Your Orqestra sign-in address is ${companyEmail}.\n\n${invite ? "Activate your account and choose a password" : "Reset your password"} using this one-time link. It expires in ${TOKEN_HOURS[kind]} hours:\n${link}\n${signIn ? `\nAfterwards, sign in at ${signIn} with ${companyEmail} and your password.\n` : ""}`, { outbox: true });
    const reference = await recordLogbookEvent(mail.sent ? "invite.delivered" : "invite.delivery_failed");
    if (mail.sent) return { emailed: true };
    // Installs without an email service: show the one-time link so the admin can pass it on (issues #23, #28).
    // It is single-use, expires (TOKEN_HOURS) and its creation is already audited above.
    if (mail.reason === NO_EMAIL_SERVICE) return { emailed: false, link };
    return { emailed: false, error: withReference("Email was not delivered. Check the email settings and resend the link.", reference) };
  } catch (error) {
    const reference = await recordLogbookEvent("invite.delivery_failed");
    return { emailed: false, error: withReference(error instanceof LoginTokenUnavailable
      ? "This account is no longer eligible for that link."
      : "The sign-in link could not be sent. Try resending it.", reference) };
  }
}

/** Pending activation goes to the verified contact; active-account resets go to the company mailbox. */
export async function resendInvite(userId: string): Promise<Delivery> {
  const actor = await requireRole(...rolesFor("users.invite"));
  const user = await db.user.findUnique({ where: { id: userId }, select: { email: true, active: true, onboardingEmail: true, onboardingPending: true } });
  if (!user) throw new EmployeeError("That person was not found.");
  if (user.onboardingPending && !user.active && user.onboardingEmail) {
    return deliverCompanyLink(actor.id, userId, "INVITE", user.email, user.onboardingEmail);
  }
  if (!user.active || user.onboardingPending) throw new EmployeeError("An inactive account cannot receive a sign-in link.");
  return deliverCompanyLink(actor.id, userId, "RESET", user.email, user.email);
}

export type EmployeeRow = { id: string; userId: string; name: string; email: string; title: string; department: string | null; manager: string | null; role: RoleName; active: boolean; status: string; invited: boolean };

export const EMPLOYEE_PAGE_SIZE = 25;

const rowSelect = {
  id: true, userId: true, title: true, status: true, departmentId: true, managerId: true,
  user: { select: { name: true, email: true, role: true, active: true, onboardingPending: true } },
  department: { select: { name: true } },
  manager: { select: { user: { select: { name: true } } } },
} as const;

type Raw = Awaited<ReturnType<typeof loadAll>>[number];
const loadAll = () => db.employee.findMany({ select: rowSelect, orderBy: { user: { name: "asc" } } });

function toRow(e: Raw): EmployeeRow {
  return {
    id: e.id, userId: e.userId, name: e.user.name, email: e.user.email, title: e.title,
    department: e.department?.name ?? null, manager: e.manager?.user.name ?? null,
    role: e.user.role as RoleName, active: e.user.active, status: e.status, invited: e.user.onboardingPending,
  };
}

/** Everyone the viewer may see: all staff for Owner/Admin, the reporting tree for a Manager. Columns are chosen explicitly, so no password data leaves this file. */
export async function listEmployees(): Promise<EmployeeRow[]> {
  await requireRole(...rolesFor("employees.list_reports"));
  return (await loadAll()).map(toRow);
}

/** Search, department filter and paging over the rows the viewer may see (FR-M2-04, -05). */
export async function searchEmployees(f: { q?: string; departmentId?: string; page?: number }) {
  const all = await listEmployees();
  const deptName = f.departmentId ? (await db.department.findUnique({ where: { id: f.departmentId }, select: { name: true } }))?.name : undefined;
  const needle = (f.q ?? "").trim().toLowerCase();
  const rows = all.filter(
    (e) => (!deptName || e.department === deptName) && (!needle || [e.name, e.email, e.title, e.department ?? ""].some((v) => v.toLowerCase().includes(needle))),
  );
  const pages = Math.max(1, Math.ceil(rows.length / EMPLOYEE_PAGE_SIZE));
  const page = Math.min(Math.max(1, f.page ?? 1), pages);
  return { total: all.length, matched: rows.length, page, pages, rows: rows.slice((page - 1) * EMPLOYEE_PAGE_SIZE, page * EMPLOYEE_PAGE_SIZE) };
}

export async function getEmployee(id: string) {
  const rows = await listEmployees();
  return rows.find((r) => r.id === id) ?? null;
}

export async function listDepartments() {
  await requireRole(...rolesFor("employees.list_reports"));
  return db.department.findMany({ where: { mergedIntoId: null }, orderBy: { name: "asc" } });
}

export async function createDepartment(name: string): Promise<void> {
  const actor = await requireRole(...rolesFor("employees.manage"));
  const n = name.trim();
  if (n.length < 2) throw new EmployeeError("Enter a department name.");
  const d = await db.department.upsert({ where: { name: n }, update: {}, create: { name: n } });
  await emit(actor.id, "employee.updated", "Department", d.id, { created: n });
}
