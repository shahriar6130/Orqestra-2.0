import Link from "next/link";
import { connection } from "next/server";
import { Card } from "@/components/ui/Card";
import { NoAccess } from "@/components/ui/NoAccess";
import { Activity, ArrowLeft, ArrowRight, MonitorCog, UserPlus } from "lucide-react";
import { StatusPill } from "@/components/ui/Status";
import { allowed } from "@/server/page-access";
import { listLogbookAccounts } from "@/server/platform/logbook-accounts";

export const instant = false;
const control = "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-control text-sm font-medium no-underline transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-strong";
const secondary = `${control} border border-line bg-surface text-ink hover:border-brand-strong hover:bg-tint`;
const roleName = { SUPER_ADMIN: "Super Admin", ADMIN: "HR Admin", EMPLOYEE: "Employee" };

export default async function AccountsPage({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  await connection();
  if (!(await allowed("logbook.view"))) return <NoAccess />;
  const params = await searchParams;
  const { q, page, pages, total, rows } = await listLogbookAccounts(params.q, params.page);
  const href = (p: number) => `/logbook/accounts?${new URLSearchParams({ q, page: String(p) })}`;
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[clamp(26px,3vw,34px)] leading-tight text-ink">Account directory</h1>
        <nav aria-label="Logbook sections" className="flex flex-wrap gap-2">
          <Link href="/logbook" data-no-swap className={`${secondary} h-10 px-3`}><Activity size={16} aria-hidden />Activity</Link>
          <Link href="/logbook/system" data-no-swap className={`${secondary} h-10 px-3`}><MonitorCog size={16} aria-hidden />System diagnostics</Link>
          <Link href="/employees/new" data-no-swap className={`${control} h-10 bg-action px-4 text-on-action hover:bg-action-hover`}><UserPlus size={16} aria-hidden />Issue company account</Link>
        </nav>
      </div>
      <Card>
        <form method="get" className="mb-5 flex flex-wrap gap-3">
          <input name="q" aria-label="Search accounts" placeholder="Name, company email, or designation" defaultValue={q} maxLength={100} className="h-10 w-full max-w-sm rounded-control border border-line bg-surface px-3" />
          <button type="submit" data-no-swap className={`${secondary} h-10 px-4`}>Search</button>
        </form>
        {rows.length ? <div className="overflow-x-auto"><table className="w-full text-left text-sm">
          <caption className="sr-only">Company accounts and credential status</caption>
          <thead><tr>{["Name", "Company email", "Designation", "Role", "Credential status", "Account"].map((column) => <th key={column} scope="col" className="pb-2 pr-4 font-medium">{column}</th>)}</tr></thead>
          <tbody className="divide-y divide-line">
            {rows.map((r) => <tr key={r.id}>
              <td className="py-2.5 pr-4">{r.name}</td>
              <td className="py-2.5 pr-4">{r.email}</td>
              <td className="py-2.5 pr-4">{r.employee?.title ?? "—"}</td>
              <td className="py-2.5 pr-4">{roleName[r.role]}</td>
              <td className="py-2.5 pr-4"><StatusPill tone={r.onboardingPending ? "warning" : !r.active ? "danger" : r.hasPassword ? "success" : "neutral"}>{r.onboardingPending ? "Activation pending" : !r.active ? "Deactivated" : r.hasPassword ? "Password set" : "No local password"}</StatusPill></td>
              <td className="py-1.5">{r.employee ? <Link href={`/employees/${r.employee.id}#account`} aria-label={`Manage account for ${r.name}`} data-no-swap className={`${control} h-[32px] bg-tint px-3 text-brand-strong hover:bg-action hover:text-on-action`}>Manage</Link> : "—"}</td>
            </tr>)}
          </tbody>
        </table></div> : <p className="text-muted">No matching accounts.</p>}
        <nav aria-label="Account pages" className="mt-4 flex flex-wrap items-center gap-4 text-sm text-muted">
          <span>{total} accounts · Page {page} of {pages}</span>
          {page > 1 && <Link href={href(page - 1)} data-no-swap className={`${secondary} h-9 px-3`}><ArrowLeft size={14} aria-hidden />Previous</Link>}
          {page < pages && <Link href={href(page + 1)} data-no-swap className={`${secondary} h-9 px-3`}>Next<ArrowRight size={14} aria-hidden /></Link>}
        </nav>
      </Card>
    </div>
  );
}