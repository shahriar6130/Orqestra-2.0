import { connection } from "next/server";
import { ComposeForm } from "@/components/mail/ComposeForm";
import { NoAccess } from "@/components/ui/NoAccess";
import { dayLabel, quoteBody, replySubject } from "@/lib/mail-format";
import { getSignedInUser } from "@/server/current-user";
import { getMail, listPeople } from "@/server/mailbox";
import { allowed } from "@/server/page-access";

export const instant = false;

// A new mail, or a reply (?reply=<id>) / reply to all (&all=1) with the original quoted underneath.
export default async function ComposePage({ searchParams }: { searchParams: Promise<{ reply?: string; all?: string; to?: string }> }) {
  await connection();
  if (!(await allowed("announcements.submit"))) return <NoAccess />;
  const sp = await searchParams;
  const me = await getSignedInUser();
  const [people, original] = await Promise.all([listPeople(), sp.reply ? getMail(sp.reply) : null]);
  let initial = { to: sp.to ? [sp.to] : [] as string[], cc: [] as string[], subject: "", body: "" };
  if (original) {
    const m = original.selected;
    const to = m.mine ? m.to.map((p) => p.id) : [m.from.id, ...(sp.all ? m.to.filter((p) => p.id !== me?.id && p.id !== m.from.id).map((p) => p.id) : [])];
    initial = {
      to, cc: sp.all ? m.cc.filter((p) => p.id !== me?.id).map((p) => p.id) : [], subject: replySubject(m.subject),
      body: quoteBody(m.from.name, dayLabel(m.at, new Date()), m.body),
    };
  }
  return (
    <div className="flex h-[calc(100dvh-7rem)] min-h-[480px] flex-col overflow-hidden border border-line bg-surface/70">
      <header className="border-b border-line px-6 py-4"><h1 className="text-[26px]">{original ? "Reply" : "New mail"}</h1></header>
      <ComposeForm people={people} replyToId={original ? original.selected.id : null} initial={initial} />
    </div>
  );
}
