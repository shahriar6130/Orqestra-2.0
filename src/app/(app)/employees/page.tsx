import { Suspense } from "react";
import { UserPlus } from "lucide-react";
import { EmployeesFrame } from "@/components/layout/frames";
import Link from "next/link";
import { connection } from "next/server";
import { NoAccess } from "@/components/ui/NoAccess";
import { allowed } from "@/server/page-access";
import { Card } from "@/components/ui/Card";
import { ScrollableTable } from "@/components/ui/ScrollableTable";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusPill } from "@/components/ui/Status";
import { PersonAvatar } from "@/components/employees/PersonAvatar";
import { can } from "@/lib/roles";
import { getSignedInUser } from "@/server/current-user";
import { listDepartments, searchEmployees } from "@/server/hr/employees";
import { employeePhotoUrls } from "@/server/hr/photos";
import { getT } from "@/server/i18n";

export const instant = false;

type Search = Promise<{ q?: string; dept?: string; page?: string }>;

// The title and the card frame are on screen at once; only the rows wait for the database.
export default function EmployeesPage({ searchParams }: { searchParams: Search }) {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Employees" />
      <Suspense fallback={<EmployeesFrame />}><EmployeesBody searchParams={searchParams} /></Suspense>
    </div>
  );
}

async function EmployeesBody({ searchParams }: { searchParams: Search }) {
  await connection();
  if (!(await allowed("employees.list_reports"))) return <NoAccess />;
  const t = await getT();
  const { q = "", dept = "", page: pageParam } = await searchParams;
  const user = await getSignedInUser();
  const canManage = can("users.invite", user?.role);
  const [data, departments, photos] = await Promise.all([searchEmployees({ q, departmentId: dept || undefined, page: Number(pageParam) || 1 }), listDepartments(), employeePhotoUrls()]);
  const rows = data.rows;
  const qs = (p: number) => new URLSearchParams({ ...(q ? { q } : {}), ...(dept ? { dept } : {}), page: String(p) }).toString();

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <form className="mb-4">
          <div className="flex flex-wrap gap-3">
            <input name="q" defaultValue={q} placeholder="Search by name, title or email" aria-label="Search employees" className="h-11 w-full max-w-[360px] rounded-control border border-line bg-surface px-3 text-[15px] outline-none focus:border-brand" />
            <select name="dept" defaultValue={dept} aria-label="Department" className="h-11 rounded-control border border-line bg-surface px-3 text-[15px] outline-none focus:border-brand">
              <option value="">All departments</option>
              {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
            <button type="submit" className="inline-flex h-11 items-center rounded-control border border-line px-4 text-[15px] text-ink hover:bg-tint">Filter</button>
            {canManage ? (
              <Link href="/employees/new" className="ml-auto inline-flex h-11 items-center gap-2 rounded-control bg-action px-4 text-[15px] font-medium text-on-action hover:bg-action-hover">
                <UserPlus size={16} aria-hidden /> Issue company account
              </Link>
            ) : null}
          </div>
        </form>
        {rows.length === 0 ? (
          <p className="text-muted">{data.total === 0 ? "No employees yet." : "No one matches that search."}</p>
        ) : (
          <ScrollableTable label={t("table.employees")} hint={t("table.scroll_hint")}>
            <table className="w-full text-left text-[15px]">
              <thead className="text-[13px] text-muted">
                <tr><th className="pb-2 font-medium">Name</th><th className="pb-2 font-medium">Title</th><th className="hidden pb-2 font-medium md:table-cell">Department</th><th className="hidden pb-2 font-medium lg:table-cell">Manager</th><th className="pb-2 font-medium">Status</th></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((e) => (
                  <tr key={e.id} className="hover:bg-tint/60">
                    <td className="py-2.5 pr-3"><div className="flex items-center gap-3"><PersonAvatar name={e.name} src={photos.get(e.id)} /><div className="min-w-0"><Link href={`/employees/${e.id}`} className="text-ink hover:text-brand-strong">{e.name}</Link><p className="text-[13px] text-muted">{e.email}</p></div></div></td>
                    <td className="py-2.5 pr-3 text-ink">{e.title}</td>
                    <td className="hidden py-2.5 pr-3 text-muted md:table-cell">{e.department ?? "–"}</td>
                    <td className="hidden py-2.5 pr-3 text-muted lg:table-cell">{e.manager ?? "–"}</td>
                    <td className="py-2.5">{!e.active ? <StatusPill tone="danger">Deactivated</StatusPill> : e.invited ? <StatusPill tone="warning">Invited</StatusPill> : e.status === "ON_NOTICE" ? <StatusPill tone="warning">On notice</StatusPill> : <StatusPill tone="success">Active</StatusPill>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollableTable>
        )}
        <div className="mt-4 flex items-center justify-between text-[13px] text-muted">
          <span className="tabular-nums">{data.matched} of {data.total} · page {data.page} of {data.pages}</span>
          <span className="flex gap-4">
            {data.page > 1 ? <Link href={`/employees?${qs(data.page - 1)}`} className="text-brand-strong">Previous</Link> : null}
            {data.page < data.pages ? <Link href={`/employees?${qs(data.page + 1)}`} className="text-brand-strong">Next</Link> : null}
          </span>
        </div>
      </Card>
    </div>
  );
}
