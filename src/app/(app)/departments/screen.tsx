import { Pencil, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { PageHeader } from "@/components/ui/PageHeader";
import { DepartmentForm } from "./department-form";
import { DeleteDepartmentPanel } from "./delete-panel";
import { MergeDepartmentsForm } from "./merge-form";

type DepartmentRow = { id: string; name: string; mergedIntoId?: string | null; mergedInto?: { id: string; name: string } | null; _count: { employees: number } };

export function DepartmentsScreen({ departments, canMerge = false, mergeSource }: { departments: DepartmentRow[]; canMerge?: boolean; mergeSource?: string }) {
  const active = departments.filter((department) => !department.mergedIntoId);
  const merged = departments.filter((department) => department.mergedIntoId);
  return <div className="space-y-7">
    <PageHeader title="Departments" action={<Link href="/departments/new" className="inline-flex h-11 items-center gap-2 rounded-control bg-action px-4 text-[15px] font-medium text-on-action hover:bg-action-hover"><Plus size={16} aria-hidden />Add department</Link>} />
    <section aria-label="Department list">
      <div className="mb-3 flex items-center justify-between"><h2 className="sr-only">Departments</h2><span className="text-sm text-muted">{active.length} active</span></div>
      <ul className="divide-y divide-line border-y border-line">
        {active.map((department) => <li key={department.id} className="flex flex-wrap items-start gap-3 py-4">
          <div className="min-w-0 flex-1"><p className="break-words text-base text-ink">{department.name}</p><p className="text-sm text-muted">{department._count.employees} {department._count.employees === 1 ? "employee" : "employees"}</p></div>
          <details className="group ml-auto shrink-0 open:w-full sm:open:w-auto sm:open:min-w-[380px]">
            <summary aria-label={`Rename ${department.name}`} className="ml-auto flex min-h-9 w-fit cursor-pointer list-none items-center gap-2 px-2 text-sm text-brand-strong hover:bg-tint focus-visible:outline-brand [&::-webkit-details-marker]:hidden"><Pencil size={14} strokeWidth={1.6} aria-hidden />Rename</summary>
            <div className="mt-3 border-l border-line pl-4"><DepartmentForm department={department} /></div>
          </details>
          {canMerge ? <details className="group shrink-0 open:w-full sm:open:w-auto sm:open:min-w-[380px]">
            <summary aria-label={`Delete ${department.name}`} className="ml-auto flex min-h-9 w-fit cursor-pointer list-none items-center gap-2 px-2 text-sm text-danger hover:bg-tint focus-visible:outline-brand [&::-webkit-details-marker]:hidden"><Trash2 size={14} strokeWidth={1.6} aria-hidden />Delete</summary>
            <div className="mt-3 border-l border-line pl-4"><DeleteDepartmentPanel department={department} /></div>
          </details> : null}
        </li>)}
      </ul>
      {!active.length && <p className="py-4 text-muted">No departments yet.</p>}
    </section>
    {canMerge ? <section id="merge-departments" aria-label="Department mergers" className="border-t border-line pt-6">
      <h2 className="mb-3 text-lg font-semibold">Merge departments</h2>
      <MergeDepartmentsForm key={mergeSource ?? "none"} departments={active} initialSourceId={active.some((d) => d.id === mergeSource) ? mergeSource : undefined} />
    </section> : null}
    {merged.length ? <section aria-label="Merged departments" className="border-t border-line pt-5"><h2 className="mb-3 text-lg font-semibold">Merger history</h2><ul className="divide-y divide-line">{merged.map((department) => <li key={department.id} className="flex flex-wrap justify-between gap-2 py-3 text-sm"><span>{department.name}</span><span className="text-muted">Merged into {department.mergedInto?.name ?? "another department"}</span></li>)}</ul></section> : null}
  </div>;
}
