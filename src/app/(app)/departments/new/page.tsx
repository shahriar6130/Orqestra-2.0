import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { NoAccess } from "@/components/ui/NoAccess";
import { PageHeader } from "@/components/ui/PageHeader";
import { canSee } from "@/lib/roles";
import { getSignedInUser } from "@/server/current-user";
import { allowed } from "@/server/page-access";
import { DepartmentForm } from "../department-form";

export const instant = false;

// Issue #34: adding a department has its own page, opened from the button on the list.
export default async function NewDepartmentPage() {
  await connection();
  const user = await getSignedInUser();
  if (!canSee("employees", user?.role) || !(await allowed("employees.manage"))) return <NoAccess />;
  return <div className="space-y-6">
    <Link href="/departments" className="inline-flex min-h-9 items-center gap-2 text-sm text-brand-strong hover:underline"><ArrowLeft size={14} aria-hidden />Departments</Link>
    <PageHeader title="Add a department" />
    <section aria-label="Add department"><DepartmentForm /></section>
  </div>;
}
