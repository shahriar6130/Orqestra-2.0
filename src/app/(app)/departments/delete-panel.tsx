// Issue #17: "Delete" on a department. Departments are never deleted outright (the database refuses it,
// so employee, job and history records always keep a department). Instead this explains that and
// opens the merge form with this department already chosen as the one to remove.
import Link from "next/link";

export function DeleteDepartmentPanel({ department }: { department: { id: string; name: string; _count: { employees: number } } }) {
  const people = department._count.employees;
  return (
    <div className="flex max-w-[520px] flex-col gap-3 text-sm text-ink">
      <p>
        A department is removed by merging it into another.{" "}
        {people > 0 ? `Its ${people} ${people === 1 ? "employee moves" : "employees move"} too.` : "It has no employees."}
      </p>
      <Link href={`/departments?merge=${encodeURIComponent(department.id)}#merge-departments`} scroll
        className="inline-flex h-10 w-fit items-center rounded-control border border-line px-4 text-[15px] text-ink hover:bg-tint">
        Merge {department.name} into another department
      </Link>
    </div>
  );
}
