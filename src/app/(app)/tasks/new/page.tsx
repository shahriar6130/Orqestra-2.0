import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { TaskForm } from "@/components/tasks/TaskForm";
import { NoAccess } from "@/components/ui/NoAccess";
import { PageHeader } from "@/components/ui/PageHeader";
import { can } from "@/lib/roles";
import { getSignedInUser } from "@/server/current-user";
import { db } from "@/server/db";
import { allowed } from "@/server/page-access";
import { listAssignable } from "@/server/work-tasks";

export const instant = false;

export default async function NewTaskPage() {
  await connection();
  if (!(await allowed("tasks.work"))) return <NoAccess />;
  const me = await getSignedInUser();
  const [people, reports] = await Promise.all([
    listAssignable(),
    me ? db.employee.findMany({ where: { manager: { userId: me.id } }, select: { userId: true } }) : [],
  ]);
  const back = me && can("tasks.monitor", me.role) ? "/tasks" : "/portal/tasks";
  return <div className="space-y-6">
    <Link href={back} className="inline-flex min-h-9 items-center gap-2 text-sm text-brand-strong hover:underline"><ArrowLeft size={14} aria-hidden />Tasks</Link>
    <PageHeader title="Assign a task" />
    <TaskForm people={people} isAdmin={Boolean(me && can("tasks.monitor", me.role))} reportIds={reports.map((r) => r.userId)} />
  </div>;
}
