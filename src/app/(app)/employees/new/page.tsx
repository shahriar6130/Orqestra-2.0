import { connection } from "next/server";
import { NoAccess } from "@/components/ui/NoAccess";
import { allowed } from "@/server/page-access";
import { EmployeeForm } from "@/components/employees/EmployeeForm";
import { PageHeader } from "@/components/ui/PageHeader";
import { resolveCompanyDomain } from "@/lib/company-email";
import { db } from "@/server/db";
import { COMPANY_ACCOUNT_ROLES, listDepartments, listEmployees, listHiredOnboardingApplications } from "@/server/hr/employees";

export const instant = false;

export default async function NewEmployeePage() {
  await connection();
  if (!(await allowed("users.invite"))) return <NoAccess />;
  const [departments, people, applications, org, accounts] = await Promise.all([
    listDepartments(), listEmployees(), listHiredOnboardingApplications(), db.organisation.findFirst({ select: { name: true, website: true, emailDomain: true } }), db.user.findMany({ select: { email: true } }),
  ]);
  // Issue #27: the company domain for suggested sign-in addresses.
  const emails = accounts.map((a) => a.email);
  const domain = resolveCompanyDomain(org ?? {}, emails);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Issue company account" />
      <EmployeeForm
        departments={departments.map((d) => ({ id: d.id, label: d.name }))}
        managers={people.map((p) => ({ id: p.id, label: p.name }))}
        roles={COMPANY_ACCOUNT_ROLES}
        domain={domain}
        takenEmails={domain ? emails.filter((e) => e.endsWith(`@${domain}`)) : []}
        applications={applications.map((a) => ({ id: a.id, label: `${a.candidate.name} · ${a.job.title}`, email: a.candidate.email }))}
      />
    </div>
  );
}
