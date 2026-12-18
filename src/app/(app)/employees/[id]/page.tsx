import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { NoAccess } from "@/components/ui/NoAccess";
import { allowed } from "@/server/page-access";
import { MonthView } from "@/components/attendance/MonthView";
import { isMonth } from "@/lib/attendance-summary";
import { localDate } from "@/lib/hr-policy";
import { AccountActions, EmployeeEditor } from "@/components/employees/EmployeeActions";
import { PersonAvatar } from "@/components/employees/PersonAvatar";
import { PhotoEditor } from "@/components/employees/PhotoEditor";
import { employeePhotoUrl } from "@/server/hr/photos";
import { Card } from "@/components/ui/Card";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusPill } from "@/components/ui/Status";
import { assignableRoles, can } from "@/lib/roles";
import { getSignedInUser } from "@/server/current-user";
import { db } from "@/server/db";
import { getMonth } from "@/server/hr/attendance";
import { leaveBalancesFor } from "@/server/hr/leave";
import { getEmployee, listDepartments, listEmployees } from "@/server/hr/employees";
import { getPolicy } from "@/server/hr/policy";

export const instant = false;

export default async function EmployeePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ month?: string; invite?: string }> }) {
  await connection();
  if (!(await allowed("employees.list_reports"))) return <NoAccess />;
  const { id } = await params;
  const sp = await searchParams;
  const user = await getSignedInUser();
  const emp = await getEmployee(id);
  if (!emp) notFound();
  const canIssue = can("users.invite", user?.role);
  const canManage = can("employees.manage", user?.role);
  const policy = await getPolicy();
  const ym = isMonth(sp.month) ? sp.month : localDate(new Date(), policy).slice(0, 7);
  const [month, departments, people, raw, balances, exitCase, photo, leaveRows, tasks] = await Promise.all([
    getMonth(id, ym),
    listDepartments(),
    listEmployees(),
    db.employee.findUnique({ where: { id }, select: { departmentId: true, managerId: true, startDate: true } }),
    leaveBalancesFor(id),
    db.exitCase.findFirst({ where: { employeeId: id }, orderBy: { createdAt: "desc" }, select: { id: true, state: true, lastWorkingDay: true } }),
    employeePhotoUrl(id),
    db.leaveRequest.findMany({ where: { employeeId: id }, orderBy: { startDate: "desc" }, take: 8, select: { id: true, startDate: true, endDate: true, days: true, state: true, type: { select: { name: true } } } }),
    db.exitTask.findMany({ where: { ownerId: id, state: "OPEN" }, orderBy: { dueOn: "asc" }, take: 8, select: { id: true, title: true, dueOn: true, caseId: true } }),
  ]);
  const ymd = (d: Date) => d.toISOString().slice(0, 10);
  const tenureDays = raw ? Math.max(0, Math.floor((new Date().getTime() - raw.startDate.getTime()) / 86_400_000)) : 0;
  const tenure = tenureDays >= 365 ? `${Math.floor(tenureDays / 365)} y ${Math.floor((tenureDays % 365) / 30)} mo` : tenureDays >= 30 ? `${Math.floor(tenureDays / 30)} mo` : `${tenureDays} d`;

  return (
    <div className="flex flex-col gap-6">
      {sp.invite && emp.invited ? (
        <div role="status" className="rounded-card border border-line bg-tint p-4 text-ink">
          {emp.name} is set up as an administrator. Use <span className="font-medium">Send invite again</span> under Account to get their link to choose a password.
        </div>
      ) : null}
      <div className="flex items-center gap-4">
        {canManage ? null : <PersonAvatar name={emp.name} src={photo} size={56} />}
        <PageHeader title={emp.name} description={`${emp.title}${emp.department ? ` · ${emp.department}` : ""}`} />
      </div>
      <Card>
        <dl className="grid gap-4 text-[15px] sm:grid-cols-[minmax(0,1.8fr)_repeat(4,minmax(0,1fr))]">
          <div><dt className="text-[13px] text-muted">Email</dt><dd className="break-words text-ink">{emp.email}</dd></div>
          <div><dt className="text-[13px] text-muted">Manager</dt><dd className="text-ink">{emp.manager ?? "–"}</dd></div>
          <div><dt className="text-[13px] text-muted">Role</dt><dd className="text-ink">{emp.role === "SUPER_ADMIN" ? "Super Admin" : emp.role === "ADMIN" ? "HR Admin" : "Employee"}</dd></div>
          <div><dt className="text-[13px] text-muted">Joined</dt><dd className="text-ink">{raw ? `${ymd(raw.startDate)} · ${tenure}` : "–"}</dd></div>
          <div><dt className="text-[13px] text-muted">Status</dt><dd>{!emp.active ? <StatusPill tone="danger">Deactivated</StatusPill> : emp.invited ? <StatusPill tone="warning">Invited</StatusPill> : <StatusPill tone="success">Active</StatusPill>}</dd></div>
        </dl>
      </Card>

      {canManage ? (
        <>
          <Card>
            <h2 className="mb-4 text-[17px] font-semibold text-ink">Details</h2>
            <div className="mb-6"><PhotoEditor id={id} name={emp.name} src={photo} /></div>
            <EmployeeEditor
              id={id} title={emp.title} departmentId={raw?.departmentId ?? ""} managerId={raw?.managerId ?? ""} role={emp.role} isOwner={emp.role === "SUPER_ADMIN"}
              departments={departments.map((d) => ({ id: d.id, label: d.name }))}
              managers={people.filter((p) => p.id !== id).map((p) => ({ id: p.id, label: p.name }))}
              roles={assignableRoles(user?.role)}
            />
          </Card>
          {canIssue ? <div id="account"><Card>
            <h2 className="mb-4 text-[17px] font-semibold text-ink">Account</h2>
            <AccountActions userId={emp.userId} employeeId={id} active={emp.active} invited={emp.invited} isOwner={emp.role === "SUPER_ADMIN"} isSelf={emp.userId === user?.id} />
          </Card></div> : null}
        </>
      ) : null}

      <Card>
        <h2 className="mb-4 text-[17px] font-semibold text-ink">Leave this year</h2>
        <dl className="grid gap-4 sm:grid-cols-4">
          {balances.map((b) => (
            <div key={b.typeId}>
              <dt className="text-[13px] text-muted">{b.name}</dt>
              <dd className="text-[17px] tabular-nums text-ink">{b.limited ? `${b.remaining} of ${b.allowance} left` : `${b.used} taken`}</dd>
            </div>
          ))}
        </dl>
      </Card>

      <Card>
        <h2 className="mb-4 text-[17px] font-semibold text-ink">Recent leave requests</h2>
        {leaveRows.length ? <ul className="divide-y divide-line text-[15px]">
          {leaveRows.map((l) => <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <span className="text-ink">{l.type.name} · {ymd(l.startDate)} to {ymd(l.endDate)} · {l.days} {l.days === 1 ? "day" : "days"}</span>
            <StatusPill tone={l.state === "APPROVED" ? "success" : l.state === "PENDING" ? "warning" : "neutral"}>{l.state.charAt(0) + l.state.slice(1).toLowerCase()}</StatusPill>
          </li>)}
        </ul> : <p className="text-muted">No leave requests yet.</p>}
      </Card>

      <Card>
        <h2 className="mb-4 text-[17px] font-semibold text-ink">Open tasks</h2>
        {tasks.length ? <ul className="divide-y divide-line text-[15px]">
          {tasks.map((task) => <li key={task.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <Link href={`/exit/${task.caseId}#task-${task.id}`} className="text-brand-strong underline underline-offset-4">{task.title}</Link>
            <span className="text-[13px] text-muted">{task.dueOn ? `Due ${ymd(task.dueOn)}` : "No due date"}</span>
          </li>)}
        </ul> : <p className="text-muted">No open tasks.</p>}
      </Card>

      {exitCase ? (
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-[17px] font-semibold text-ink">Exit</h2>
              <p className="text-[14px] text-muted">Last working day {exitCase.lastWorkingDay.toISOString().slice(0, 10)}</p>
            </div>
            <Link href={`/exit/${exitCase.id}`} className="text-brand-strong underline underline-offset-4">Open the exit case</Link>
          </div>
        </Card>
      ) : null}

      <MonthView ym={ym} base={`/employees/${id}`} lines={month.lines} summary={month.summary} tz={policy.timezone} />
    </div>
  );
}
