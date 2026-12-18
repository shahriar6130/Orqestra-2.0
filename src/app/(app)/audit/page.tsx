import { redirect } from "next/navigation";

// Issue #43: the audit log is now the Activity view of the Logbook. Old links and bookmarks keep working.
export default async function AuditRedirect({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const keep = new URLSearchParams(Object.entries({ actor: sp.actor, from: sp.from, to: sp.to, page: sp.page }).filter((e): e is [string, string] => Boolean(e[1])));
  redirect(keep.size ? `/logbook?${keep}` : "/logbook");
}
