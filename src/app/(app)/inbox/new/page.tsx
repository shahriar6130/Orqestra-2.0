import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { NewMessage } from "@/components/mail/NewMessage";
import { NoAccess } from "@/components/ui/NoAccess";
import { listPeople } from "@/server/messages";
import { allowed } from "@/server/page-access";

export const instant = false;

export default async function NewMessagePage({ searchParams }: { searchParams: Promise<{ to?: string }> }) {
  await connection();
  if (!(await allowed("announcements.submit"))) return <NoAccess />;
  const sp = await searchParams;
  const people = await listPeople();
  return (
    <div data-fullbleed className="flex h-full min-h-[480px] flex-col overflow-hidden pt-8 md:pt-7">
      <header className="flex items-center gap-3 border-b border-line px-6 py-4">
        <Link href="/inbox" aria-label="Back to messages" className="grid size-9 place-items-center border border-line text-ink"><ArrowLeft size={17} aria-hidden /></Link>
        <h1 className="text-[26px]">New message</h1>
      </header>
      <NewMessage people={people} initial={sp.to && people.some((p) => p.id === sp.to) ? [sp.to] : []} />
    </div>
  );
}
