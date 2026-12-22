import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { ProjectForm } from "@/components/projects/ProjectForm";
import { NoAccess } from "@/components/ui/NoAccess";
import { PageHeader } from "@/components/ui/PageHeader";
import { allowed } from "@/server/page-access";
import { listInvitable } from "@/server/projects";

export const instant = false;

export default async function NewProjectPage() {
  await connection();
  if (!(await allowed("projects.work"))) return <NoAccess />;
  const people = await listInvitable();
  return (
    <div className="space-y-6">
      <Link href="/projects" className="inline-flex min-h-9 items-center gap-2 text-sm text-brand-strong hover:underline"><ArrowLeft size={14} aria-hidden />Projects</Link>
      <PageHeader title="Start a project" description="You lead the project. The people you invite are asked first, and join only when they accept." />
      <ProjectForm people={people} />
    </div>
  );
}
