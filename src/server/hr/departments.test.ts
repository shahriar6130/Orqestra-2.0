import { Prisma } from "@prisma/client";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createDepartmentAction, renameDepartmentAction } from "@/app/(app)/departments/actions";
import DepartmentsPage from "@/app/(app)/departments/page";
import { NoAccess } from "@/components/ui/NoAccess";
import { rolesFor } from "@/lib/roles";
import { Forbidden } from "@/server/guard";
import { createDepartment, listManagedDepartments, renameDepartment } from "./departments";

const mocks = vi.hoisted(() => {
  const tx = { department: { create: vi.fn(), update: vi.fn() }, event: { create: vi.fn() } };
  return {
    user: vi.fn(),
    confirm: vi.fn(async (): Promise<{ ok: true } | { ok: false; error: string }> => ({ ok: true })),
    revalidatePath: vi.fn(),
    findMany: vi.fn(),
    tx,
    transaction: vi.fn((fn: (client: typeof tx) => unknown) => fn(tx)),
  };
});

vi.mock("@/server/current-user", () => ({ getSignedInUser: mocks.user }));
vi.mock("@/server/confirm-password", () => ({ confirmPassword: mocks.confirm }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("next/server", () => ({ connection: vi.fn() }));
vi.mock("@/components/ui/NoAccess", () => ({ NoAccess: vi.fn() }));
vi.mock("@/server/db", () => ({ db: { department: { findMany: mocks.findMany }, $transaction: mocks.transaction } }));

const managers = rolesFor("employees.manage");

beforeEach(() => {
  vi.clearAllMocks();
  mocks.user.mockResolvedValue({ id: "actor", role: managers[0], locale: "en" });
});

describe("createDepartment", () => {
  it.each(managers)("creates and audits a trimmed name for %s", async (role) => {
    mocks.user.mockResolvedValue({ id: "actor", role, locale: "en" });
    mocks.tx.department.create.mockResolvedValue({ id: "dept-1", name: "Operations" });

    await expect(createDepartment("  Operations  ")).resolves.toEqual({ id: "dept-1", name: "Operations" });
    expect(mocks.tx.department.create).toHaveBeenCalledWith({ data: { name: "Operations" } });
    expect(mocks.tx.event.create).toHaveBeenCalledWith({
      data: { actorId: "actor", verb: "department.created", subjectType: "Department", subjectId: "dept-1", meta: { name: "Operations" } },
    });
  });

  it.each([null, "   ", "x".repeat(121)])("rejects invalid names before starting a write transaction: %s", async (name) => {
    await expect(createDepartment(name)).rejects.toThrow(/department name/i);
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("returns a friendly error on the database's unique name constraint", async () => {
    mocks.tx.department.create.mockRejectedValueOnce(new Prisma.PrismaClientKnownRequestError("unique", { code: "P2002", clientVersion: "test" }));

    await expect(createDepartment("Operations")).rejects.toThrow("A department with that name already exists.");
    expect(mocks.tx.event.create).not.toHaveBeenCalled();
  });

  it("rejects an employee before starting a write transaction", async () => {
    mocks.user.mockResolvedValue({ id: "employee", role: "EMPLOYEE", locale: "en" });

    await expect(createDepartment("Operations")).rejects.toBeInstanceOf(Forbidden);
    expect(mocks.transaction).not.toHaveBeenCalled();
  });
});

describe("renameDepartment", () => {
  it.each(managers)("renames only the name and audits the change for %s", async (role) => {
    mocks.user.mockResolvedValue({ id: "actor", role, locale: "en" });
    mocks.tx.department.update.mockResolvedValue({ id: "dept-1", name: "People" });

    await expect(renameDepartment("dept-1", "  People  ")).resolves.toEqual({ id: "dept-1", name: "People" });
    expect(mocks.tx.department.update).toHaveBeenCalledWith({ where: { id: "dept-1", mergedIntoId: null }, data: { name: "People" } });
    expect(mocks.tx.event.create).toHaveBeenCalledWith({
      data: { actorId: "actor", verb: "department.updated", subjectType: "Department", subjectId: "dept-1", meta: { name: "People" } },
    });
  });

  it("rejects a signed-out write before touching the database", async () => {
    mocks.user.mockResolvedValue(null);
    await expect(renameDepartment("dept-1", "People")).rejects.toBeInstanceOf(Forbidden);
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("rejects a missing id before touching the database", async () => {
    await expect(renameDepartment(null, "People")).rejects.toThrow("Choose a department to edit.");
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it.each([
    ["P2025", "That department no longer exists."],
    ["P2002", "A department with that name already exists."],
  ])("reports a failed rename (%s) without auditing it", async (code, message) => {
    mocks.tx.department.update.mockRejectedValueOnce(new Prisma.PrismaClientKnownRequestError("rename failed", { code, clientVersion: "test" }));
    await expect(renameDepartment("dept-1", "People")).rejects.toThrow(message);
    expect(mocks.tx.event.create).not.toHaveBeenCalled();
  });
});

describe("listManagedDepartments", () => {
  it("loads alphabetical departments with assigned employee counts", async () => {
    const rows = [{ id: "dept-1", name: "People", _count: { employees: 2 } }];
    mocks.findMany.mockResolvedValue(rows);
    await expect(listManagedDepartments()).resolves.toEqual(rows);
    expect(mocks.findMany).toHaveBeenCalledWith({
      where: { mergedIntoId: null },
      orderBy: { name: "asc" },
      select: { id: true, name: true, mergedIntoId: true, mergedAt: true, mergedInto: { select: { id: true, name: true } }, _count: { select: { employees: true } } },
    });
  });

  it("does not expose the department management list to employees", async () => {
    mocks.user.mockResolvedValue({ id: "employee", role: "EMPLOYEE", locale: "en" });
    await expect(listManagedDepartments()).rejects.toBeInstanceOf(Forbidden);
    expect(mocks.findMany).not.toHaveBeenCalled();
  });
});

describe("department form actions", () => {
  it("refreshes the departments and employee options after creation", async () => {
    const form = new FormData();
    form.set("name", "People");
    mocks.tx.department.create.mockResolvedValue({ id: "dept-1", name: "People" });

    // Issue #34: after adding, the person goes back to the list.
    await expect(createDepartmentAction({}, form)).rejects.toThrow("NEXT_REDIRECT");
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/departments");
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/(app)/employees", "layout");
  });

  it("asks for the password before adding a department (issue #17)", async () => {
    const form = new FormData();
    form.set("name", "People");
    form.set("password", "wrong");
    mocks.confirm.mockResolvedValueOnce({ ok: false, error: "That password is not correct." });
    await expect(createDepartmentAction({}, form)).resolves.toEqual({ error: "That password is not correct.", name: "People" });
    expect(mocks.confirm).toHaveBeenCalledWith("wrong");
    expect(mocks.tx.department.create).not.toHaveBeenCalled();
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it("returns an error to the submitted form without refreshing on validation failure", async () => {
    const form = new FormData();
    form.set("name", " ");

    await expect(createDepartmentAction({}, form)).resolves.toEqual({
      error: "Enter a department name of 1 to 120 characters.", name: " ",
    });
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it("rejects a direct edit submission from an employee", async () => {
    const form = new FormData();
    form.set("id", "dept-1");
    form.set("name", "People");
    mocks.user.mockResolvedValue({ id: "employee", role: "EMPLOYEE", locale: "en" });

    await expect(renameDepartmentAction({}, form)).resolves.toEqual({ error: "You do not have access to manage departments." });
    expect(mocks.transaction).not.toHaveBeenCalled();
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });
});

describe("Departments page", () => {
  it.each(managers)("loads the management screen for %s", async (role) => {
    mocks.user.mockResolvedValue({ id: "actor", role, locale: "en" });
    mocks.findMany.mockResolvedValue([]);
    expect((await DepartmentsPage()).type).not.toBe(NoAccess);
    expect(mocks.findMany).toHaveBeenCalledOnce();
  });

  it("renders the add button, edit controls, the department name and the employee count", async () => {
    mocks.findMany.mockResolvedValue([{ id: "dept-1", name: "People & Culture", _count: { employees: 2 } }]);
    const html = renderToStaticMarkup(await DepartmentsPage());
    expect(html).toContain("Add department");
    expect(html).toContain('href="/departments/new"');
    expect(html).not.toContain("Your password");
    expect(html).toContain("People &amp; Culture");
    expect(html).toContain("2 employees");
  });

  it("renders NoAccess for an employee without loading the management list", async () => {
    mocks.user.mockResolvedValue({ id: "employee", role: "EMPLOYEE", locale: "en" });
    expect((await DepartmentsPage()).type).toBe(NoAccess);
    expect(mocks.findMany).not.toHaveBeenCalled();
  });
});
