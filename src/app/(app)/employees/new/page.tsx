import { connection } from "next/server";
import { NoAccess } from "@/components/ui/NoAccess";
import { allowed } from "@/server/page-access";
import { EmployeeForm } from "@/components/employees/EmployeeForm";
import { PageHeader } from "@/components/ui/PageHeader";
import { resolveCompanyDomain } from "@/lib/company-email";
import { db } from "@/server/db";
import { COMPANY_ACCOUNT_ROLES, listDepartments, listEmployees, listHiredOnboardingApplications } from "@/server/hr/employees";

export const instant = false;

type Prefill = { name: string; email: string; title: string };

function readPrefill(value: string | string[] | undefined): Prefill | undefined {
  if (typeof value !== "string") return undefined;
  try {
    const parsed: unknown = JSON.parse(value);
    if (!parsed || typeof parsed !== "object") return undefined;
    const p = parsed as Record<string, unknown>;
    if ([p.name, p.email, p.title].some((part) => typeof part !== "string" || !part.trim())) return undefined;
    return { name: p.name as string, email: p.email as string, title: p.title as string };
  } catch {
    return undefined;
  }
}

export default async function NewEmployeePage({ searchParams }: { searchParams: Promise<{ prefill?: string | string[] }> }) {
  await connection();
  if (!(await allowed("users.invite"))) return <NoAccess />;
  const { prefill } = await searchParams;
  const initialPrefill = readPrefill(prefill);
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
        initialPrefill={initialPrefill}
      />
    </div>
  );
}
