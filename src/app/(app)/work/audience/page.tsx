import { PersonAvatar } from "@/components/employees/PersonAvatar";
import Link from "next/link";
import { connection } from "next/server";
import { NoAccess } from "@/components/ui/NoAccess";
import { Card } from "@/components/ui/Card";
import { PageHeader } from "@/components/ui/PageHeader";
import { listAudience } from "@/server/hiring/audience";
import { allowed } from "@/server/page-access";

export const instant = false;
export default async function AudiencePage({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  await connection();
  if (!(await allowed("hiring.manage"))) return <NoAccess />;
  const { q = "", page: rawPage } = await searchParams;
  const result = await listAudience(q, Number(rawPage) || 1);
  const queryPage = (page: number) => `/work/audience?${new URLSearchParams({ ...(q ? { q } : {}), page: String(page) })}`;
  return <div className="space-y-6">
    <PageHeader title="Website Audience" />
    <Card>
      <form className="mb-5 flex flex-wrap gap-3">
        <input type="search" name="q" defaultValue={q} aria-label="Search audience" placeholder="Search name or email" className="h-11 w-full max-w-[360px] border border-line bg-surface px-3 text-ink" />
        <button type="submit" className="h-11 border border-line px-4 text-ink">Search</button>
      </form>
      {result.rows.length ? <table aria-label="Website Audience" className="w-full text-left text-[15px]">
        <thead className="sr-only"><tr><th>Name</th><th>Action</th></tr></thead>
        <tbody className="divide-y divide-line">{result.rows.map(person => (
          <tr key={person.id} className="hover:bg-tint">
            <td className="break-words py-3 pr-3 font-medium text-ink"><span className="flex items-center gap-3"><PersonAvatar name={person.name} size={32} />{person.name}</span></td>
            <td className="text-right"><Link href={`/work/audience/${person.id}`} className="inline-flex min-h-11 items-center px-3 text-brand-strong underline underline-offset-4">View<span className="sr-only"> {person.name}</span></Link></td>
          </tr>
        ))}</tbody>
      </table> : <p className="text-ink">{q ? "No visitors match this search." : "No website visitors yet."}</p>}
      <div className="mt-4 flex items-center justify-between text-sm text-muted"><span>{result.total} visitors · page {result.page} of {result.pages}</span><span className="flex gap-4">{result.page > 1 ? <Link href={queryPage(result.page - 1)} className="text-brand-strong">Previous</Link> : null}{result.page < result.pages ? <Link href={queryPage(result.page + 1)} className="text-brand-strong">Next</Link> : null}</span></div>
    </Card>
  </div>;
}
