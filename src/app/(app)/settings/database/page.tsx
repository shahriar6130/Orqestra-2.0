import Link from "next/link";
import { connection } from "next/server";
import { ImportEmployees } from "@/components/data/ImportEmployees";
import { RunRetention } from "@/components/data/RunRetention";
import { Card } from "@/components/ui/Card";
import { NoAccess } from "@/components/ui/NoAccess";
import { PageHeader } from "@/components/ui/PageHeader";
import { allowed } from "@/server/page-access";

export const instant = false;

export default async function DatabaseSettingsPage() {
  await connection();
  if (!(await allowed("data.manage"))) return <NoAccess />;
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Data export and import" />
      <p className="text-[14px] text-muted">The database connection is now under <Link href="/settings" className="text-brand-strong underline underline-offset-4">Settings</Link>.</p>
      <Card>
        <h2 className="mb-2 font-semibold text-ink">Export</h2>
        <p className="mb-3 text-[14px] text-muted">Everyone in the company as a spreadsheet (CSV): name, email, title, department, manager, role, start date and status. No passwords or private notes. The download is recorded in the audit log.</p>
        <a href="/api/export/employees" download className="inline-flex h-10 items-center rounded-control border border-line px-4 text-[15px] text-ink hover:bg-tint">Download employees (CSV)</a>
      </Card>
      <Card>
        <h2 className="mb-2 font-semibold text-ink">Import employees</h2>
        <ImportEmployees />
      </Card>
      <Card>
        <h2 className="mb-3 font-semibold text-ink">Data retention</h2>
        <RunRetention />
        <Link href="/settings/data" className="mt-4 inline-block text-brand-strong underline">Data exports and anonymisation</Link>
      </Card>
    </div>
  );
}
