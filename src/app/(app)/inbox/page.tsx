import { Bot, MessageSquarePlus } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { AutoRefresh } from "@/components/messages/AutoRefresh";
import { ChatPane } from "@/components/messages/ChatPane";
import { PersonAvatar } from "@/components/employees/PersonAvatar";
import { dayLabel } from "@/lib/messaging";
import { db } from "@/server/db";
import { getSignedInUser } from "@/server/current-user";
import { getThread, listConversations, listPeople } from "@/server/messages";
import { allowed } from "@/server/page-access";
import { NoAccess } from "@/components/ui/NoAccess";
import { startConversationAction } from "./message-actions";

export const instant = false;

const time = (iso: string) => new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dhaka", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));
const short = (iso: string, now: Date) => { const d = dayLabel(iso, now); return d === "Today" ? time(iso) : d; };

// Issue #49: the inbox is a messenger. Conversations on the left with who wrote last and unread counts,
// the selected thread on the right with each message attributed. Agent proposals keep their own thread.
export default async function InboxPage({ searchParams }: { searchParams: Promise<{ c?: string }> }) {
  await connection();
  if (!(await allowed("announcements.submit"))) return <NoAccess />;
  const me = await getSignedInUser();
  const sp = await searchParams;
  const now = new Date();
  const [conversations, people, openProposals] = await Promise.all([
    listConversations(sp.c), listPeople(),
    me ? db.agentProposal.count({ where: { recipientUserId: me.id, state: "OPEN" } }).catch(() => 0) : 0,
  ]);
  const selectedId = conversations.some((c) => c.id === sp.c) ? sp.c! : null;
  const thread = selectedId ? await getThread(selectedId) : null;

  const items = (thread?.messages ?? []).map((m, i, all) => ({ ...m, day: dayLabel(m.at, now), divider: i === 0 || dayLabel(all[i - 1].at, now) !== dayLabel(m.at, now) }));
  return (
    <div className="flex h-[calc(100dvh-9rem)] min-h-[420px] overflow-hidden border border-line bg-surface md:h-[calc(100dvh-7rem)]">
      <AutoRefresh />
      <aside className={`${selectedId ? "hidden md:flex" : "flex"} w-full shrink-0 flex-col border-r border-line md:w-[320px]`} aria-label="Conversations">
        <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
          <h1 className="text-[20px] font-semibold text-ink">Messages</h1>
          <details className="relative">
            <summary aria-label="New message" className="grid size-9 cursor-pointer list-none place-items-center rounded-control text-brand-strong hover:bg-tint [&::-webkit-details-marker]:hidden"><MessageSquarePlus size={18} aria-hidden /></summary>
            <form action={startConversationAction} className="absolute right-0 z-10 mt-2 flex w-64 flex-col gap-2 rounded-card border border-line bg-surface p-3 shadow-lg">
              <label htmlFor="new-to" className="text-[13px] font-medium text-ink">Message</label>
              <select id="new-to" name="to" required defaultValue="" className="h-10 rounded-control border border-line bg-surface px-2 text-[14px]">
                <option value="" disabled>Choose a person</option>
                {people.map((p) => <option key={p.id} value={p.id}>{p.name}{p.title ? ` · ${p.title}` : ""}</option>)}
              </select>
              <button type="submit" className="h-10 rounded-control bg-action text-[14px] font-medium text-on-action hover:bg-action-hover">Start chat</button>
            </form>
          </details>
        </div>
        <ul className="min-h-0 flex-1 overflow-y-auto">
          <li>
            <Link href="/inbox/proposals" className="flex items-center gap-3 border-b border-line px-4 py-3 hover:bg-tint">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-tint text-brand-strong"><Bot size={18} aria-hidden /></span>
              <span className="min-w-0 flex-1"><span className="block text-[15px] font-medium text-ink">Agent proposals</span><span className="block truncate text-[13px] text-muted">{openProposals ? `${openProposals} waiting for you` : "Nothing waiting"}</span></span>
              {openProposals ? <span className="rounded-full bg-brand px-1.5 text-[11px] font-medium leading-5 text-white">{openProposals}</span> : null}
            </Link>
          </li>
          {conversations.map((c) => (
            <li key={c.id}>
              <Link href={`/inbox?c=${c.id}`} aria-current={c.id === selectedId ? "true" : undefined} className={`flex items-center gap-3 border-b border-line px-4 py-3 hover:bg-tint ${c.id === selectedId ? "bg-tint" : ""}`}>
                <PersonAvatar name={c.name} size={40} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-2"><span className={`truncate text-[15px] ${c.unread ? "font-semibold" : "font-medium"} text-ink`}>{c.name}</span><span className="shrink-0 text-[12px] text-muted">{short(c.lastAt, now)}</span></span>
                  <span className={`block truncate text-[13px] ${c.unread ? "font-medium text-ink" : "text-muted"}`}>{c.lastMine ? "You: " : ""}{c.last}</span>
                </span>
                {c.unread ? <span className="rounded-full bg-brand px-1.5 text-[11px] font-medium leading-5 text-white" aria-label={`${c.unread} unread`}>{c.unread}</span> : null}
              </Link>
            </li>
          ))}
          {conversations.length === 0 ? <li className="p-6 text-[14px] text-muted">No conversations yet. Use the new message button to start one.</li> : null}
        </ul>
      </aside>

      <section className={`${selectedId ? "flex" : "hidden md:flex"} min-w-0 flex-1 flex-col`} aria-label="Conversation">
        {thread && selectedId ? (
          <>
            <header className="flex items-center gap-3 border-b border-line px-5 py-3">
              <Link href="/inbox" className="text-[14px] text-brand-strong md:hidden" aria-label="Back to conversations">←</Link>
              <PersonAvatar name={thread.other.name} size={36} />
              <div className="min-w-0"><p className="truncate text-[16px] font-semibold text-ink">{thread.other.name}</p>{thread.other.title ? <p className="truncate text-[13px] text-muted">{thread.other.title}</p> : null}</div>
            </header>
            <ChatPane conversationId={selectedId} name={thread.other.name} items={items.map((m) => ({ id: m.id, mine: m.mine, sender: m.sender, body: m.body, time: time(m.at), day: m.day, divider: m.divider }))} />
          </>
        ) : (
          <div className="grid flex-1 place-items-center p-8 text-center text-muted"><div><MessageSquarePlus size={28} className="mx-auto mb-2" aria-hidden /><p>Select a conversation, or start a new one.</p></div></div>
        )}
      </section>
    </div>
  );
}
