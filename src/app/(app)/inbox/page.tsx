import { ArrowLeft, Bot, Building2, MessageSquarePlus, Search, Trash2, Users } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { PersonAvatar } from "@/components/employees/PersonAvatar";
import { AutoRefresh } from "@/components/mail/AutoRefresh";
import { Composer } from "@/components/mail/Composer";
import { NoAccess } from "@/components/ui/NoAccess";
import { dayLabel, listStamp } from "@/lib/mail-format";
import { db } from "@/server/db";
import { getSignedInUser } from "@/server/current-user";
import { getConversation, listConversations, type Person } from "@/server/messages";
import { allowed } from "@/server/page-access";
import { deleteConversationAction } from "./message-actions";

export const instant = false;

const clock = (iso: string) => new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dhaka", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));
const names = (list: Person[]) => (list.length > 2 ? `${list.slice(0, 2).map((p) => p.name).join(", ")} +${list.length - 2}` : list.map((p) => p.name).join(", "));
/** Which departments the other people are in, so it is clear who a conversation is with. */
const departments = (list: Person[]) => { const d = [...new Set(list.map((p) => p.department).filter((x): x is string => Boolean(x)))]; return d.length > 2 ? `${d.slice(0, 2).join(", ")} +${d.length - 2}` : d.join(", "); };
const who = (list: Person[]) => (list.length === 1 ? [list[0].department, list[0].title].filter(Boolean).join(" · ") : departments(list));

// Messages: your conversations on the left, the open conversation on the right.
export default async function MessagesPage({ searchParams }: { searchParams: Promise<{ c?: string; q?: string }> }) {
  await connection();
  if (!(await allowed("announcements.submit"))) return <NoAccess />;
  const sp = await searchParams;
  const q = sp.q?.trim() ?? "";
  const me = await getSignedInUser();
  const view = sp.c ? await getConversation(sp.c) : null; // opening it marks it read, so the list comes after
  const now = new Date();
  const [rows, openProposals] = await Promise.all([
    listConversations(q),
    me ? db.agentProposal.count({ where: { recipientUserId: me.id, state: "OPEN" } }).catch(() => 0) : 0,
  ]);
  const reading = Boolean(view);

  return (
    <div data-fullbleed className="flex h-full min-h-[460px] overflow-hidden pt-8 md:pt-7">
      <AutoRefresh />
      <section aria-label="Conversations" className={`${reading ? "hidden lg:flex" : "flex"} w-full shrink-0 flex-col border-r border-line lg:w-[380px]`}>
        <div className="flex items-center gap-2 border-b border-line px-4 py-3">
          <h1 className="text-[24px]">Messages</h1>
          <Link href="/inbox/new" className="ml-auto inline-flex h-10 items-center gap-2 bg-action px-4 text-[14px] font-medium text-on-action"><MessageSquarePlus size={16} aria-hidden />New message</Link>
        </div>
        <form className="flex items-center gap-2 border-b border-line px-4">
          <Search size={15} aria-hidden className="text-muted" />
          <input name="q" defaultValue={q} placeholder="Search people, departments or text" aria-label="Search messages" className="h-10 min-w-0 flex-1 bg-transparent text-[14px] text-ink outline-none placeholder:text-muted/70" />
        </form>
        <ul className="min-h-0 flex-1 overflow-y-auto">
          {rows.map((r) => {
            const active = view?.threadId === r.threadId;
            const sub = who(r.others);
            return (
              <li key={r.threadId}>
                <Link href={`/inbox?c=${r.threadId}`} aria-current={active ? "true" : undefined} data-nav-swap
                  className={`flex items-center gap-3 border-b border-line px-4 py-3 ${active ? "bg-brand-strong text-white" : "text-ink"}`}>
                  {r.others.length === 1 ? <PersonAvatar name={r.others[0].name} size={40} /> : <span className="grid size-10 shrink-0 place-items-center bg-tint text-brand-strong"><Users size={18} aria-hidden /></span>}
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-3">
                      <span className={`truncate text-[15px] ${r.unread ? "font-semibold" : ""}`}>{names(r.others)}</span>
                      <span className="shrink-0 text-[12px] opacity-75">{listStamp(r.at, now)}</span>
                    </span>
                    {sub ? <span className="flex items-center gap-1 truncate text-[12px] opacity-80"><Building2 size={11} aria-hidden className="shrink-0" />{sub}</span> : null}
                    <span className="flex items-center gap-2">
                      <span className={`min-w-0 flex-1 truncate text-[13px] ${r.unread ? "font-medium" : "opacity-80"}`}>{r.lastFromMe ? "You: " : ""}{r.snippet}</span>
                      {r.unread ? <span aria-label={`${r.unread} unread`} className={`px-1.5 text-[12px] font-medium leading-5 ${active ? "bg-white text-brand-strong" : "bg-brand-strong text-white"}`}>{r.unread}</span> : null}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
          {rows.length === 0 ? <li className="p-8 text-center text-[14px] text-muted">{q ? "Nothing matches that search." : "No messages yet. Start one with New message."}</li> : null}
        </ul>
        <Link href="/inbox/proposals" className="flex h-11 items-center gap-3 border-t border-line px-4 text-[14px] text-sidebar-text" data-nav-swap>
          <Bot size={17} strokeWidth={1.5} aria-hidden />
          <span className="flex-1">Agent proposals</span>
          {openProposals ? <span className="bg-brand-strong px-1.5 text-[12px] font-medium text-white">{openProposals}</span> : null}
        </Link>
      </section>

      <section aria-label="Conversation" className={`${reading ? "flex" : "hidden lg:flex"} min-w-0 flex-1 flex-col`}>
        {view ? (
          <>
            <header className="space-y-2 border-b border-line px-6 py-4">
              <div className="flex items-center gap-3">
                <Link href="/inbox" aria-label="Back to conversations" className="grid size-9 shrink-0 place-items-center border border-line text-ink lg:hidden"><ArrowLeft size={17} aria-hidden /></Link>
                <h2 className="min-w-0 flex-1 truncate text-[22px] leading-tight">{view.others.length ? names(view.others) : "Only you"}</h2>
                <form action={deleteConversationAction.bind(null, view.threadId)}>
                  <button type="submit" className="inline-flex h-10 items-center gap-2 bg-danger px-4 text-[14px] text-white"><Trash2 size={15} aria-hidden />Delete</button>
                </form>
              </div>
              <ul className="flex flex-wrap gap-1.5" aria-label="People in this conversation">
                {view.others.map((p) => (
                  <li key={p.id} className="inline-flex items-center gap-1.5 bg-tint px-2.5 py-1 text-[13px] text-ink">
                    <span className="font-medium">{p.name}</span>
                    <span className="text-muted">{[p.department, p.title].filter(Boolean).join(" · ") || "No department"}</span>
                  </li>
                ))}
              </ul>
            </header>
            <div className="min-h-0 flex-1 space-y-1 overflow-y-auto px-6 py-5">
              {view.messages.map((m, i) => {
                const day = dayLabel(m.at, now);
                const header = i === 0 || day !== dayLabel(view.messages[i - 1].at, now) ? <p className="py-3 text-center text-[12px] text-muted">{day}</p> : null;
                return (
                  <div key={m.id}>
                    {header}
                    <div className={`flex ${m.mine ? "justify-end" : "justify-start"}`}>
                      <div className={`max-w-[78%] px-4 py-2.5 ${m.mine ? "bg-brand-strong text-white" : "bg-tint text-ink"}`}>
                        {!m.mine ? <p className="mb-0.5 text-[12px] font-medium text-brand-strong">{m.from.name}{m.from.department ? <span className="font-normal text-muted"> · {m.from.department}</span> : null}</p> : null}
                        <p className="whitespace-pre-wrap break-words text-[15px] leading-6">{m.body}</p>
                        <p className={`mt-1 text-right text-[11px] ${m.mine ? "text-white/75" : "text-muted"}`}>{clock(m.at)}</p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            <Composer threadId={view.threadId} toLabel={view.others.length > 1 ? `${view.others.length} people${departments(view.others) ? ` in ${departments(view.others)}` : ""}` : view.others[0] ? `${view.others[0].name}${view.others[0].department ? `, ${view.others[0].department}` : ""}` : "yourself"} />
          </>
        ) : (
          <div className="grid flex-1 place-items-center p-8 text-center text-muted"><div><MessageSquarePlus size={30} strokeWidth={1.3} className="mx-auto mb-3" aria-hidden /><p>Pick a conversation, or start a new message.</p></div></div>
        )}
      </section>
    </div>
  );
}
