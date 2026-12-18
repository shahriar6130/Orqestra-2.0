import { Archive, ArrowLeft, Bot, Inbox as InboxIcon, MailPlus, Reply, ReplyAll, Search, Send, Trash2 } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { AutoRefresh } from "@/components/mail/AutoRefresh";
import { PersonAvatar } from "@/components/employees/PersonAvatar";
import { NoAccess } from "@/components/ui/NoAccess";
import { dayLabel, listStamp } from "@/lib/mail-format";
import { db } from "@/server/db";
import { getSignedInUser } from "@/server/current-user";
import { FOLDERS, folderCounts, getMail, listMail, type Folder, type MailMessage } from "@/server/mailbox";
import { allowed } from "@/server/page-access";
import { markUnreadAction, moveMailAction } from "./mail-actions";

export const instant = false;

const TITLE: Record<Folder, string> = { inbox: "Inbox", sent: "Sent", archive: "Archive", trash: "Trash" };
const ICON = { inbox: InboxIcon, sent: Send, archive: Archive, trash: Trash2 } as const;
const stamp = (iso: string) => new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dhaka", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));

function Message({ m, open }: { m: MailMessage; open: boolean }) {
  return (
    <details open={open} className="group border border-line bg-white/60">
      <summary className="flex cursor-pointer list-none flex-wrap items-baseline gap-x-3 gap-y-1 px-5 py-3.5 [&::-webkit-details-marker]:hidden">
        <PersonAvatar name={m.from.name} size={32} />
        <span className="font-medium text-ink">{m.mine ? "You" : m.from.name}</span>
        <span className="text-[13px] text-muted">to {m.to.map((p) => p.name).join(", ")}{m.cc.length ? `, Cc ${m.cc.map((p) => p.name).join(", ")}` : ""}</span>
        <span className="ml-auto text-[13px] text-muted">{stamp(m.at)}</span>
      </summary>
      <div className="whitespace-pre-wrap break-words border-t border-line px-5 py-4 text-[15px] leading-7 text-ink">{m.body}</div>
    </details>
  );
}

// Internal company mail: folders on the left, the list in the middle, the open mail on the right.
export default async function MailPage({ searchParams }: { searchParams: Promise<{ f?: string; m?: string; q?: string }> }) {
  await connection();
  if (!(await allowed("announcements.submit"))) return <NoAccess />;
  const sp = await searchParams;
  const folder: Folder = (FOLDERS as string[]).includes(sp.f ?? "") ? (sp.f as Folder) : "inbox";
  const q = sp.q?.trim() ?? "";
  const me = await getSignedInUser();
  const view = sp.m ? await getMail(sp.m) : null; // opening it marks it read, so counts come after
  const now = new Date();
  const [rows, counts, openProposals] = await Promise.all([
    listMail(folder, q), folderCounts(),
    me ? db.agentProposal.count({ where: { recipientUserId: me.id, state: "OPEN" } }).catch(() => 0) : 0,
  ]);
  const href = (over: { f?: string; m?: string | null }) => {
    const p = new URLSearchParams();
    p.set("f", over.f ?? folder);
    if (over.m) p.set("m", over.m);
    if (q && !over.f) p.set("q", q);
    return `/inbox?${p}`;
  };
  const others = view ? [...view.selected.to, ...view.selected.cc].filter((p) => p.id !== me?.id && p.id !== view.selected.from.id) : [];
  const reading = Boolean(view);

  return (
    <div className="flex h-[calc(100dvh-9rem)] min-h-[460px] overflow-hidden border border-line bg-surface/70 md:h-[calc(100dvh-7rem)]">
      <AutoRefresh />
      <aside aria-label="Mail folders" className="hidden w-[208px] shrink-0 flex-col border-r border-line md:flex">
        <div className="p-4">
          <Link href="/inbox/compose" className="flex h-11 w-full items-center justify-center gap-2 bg-action text-[15px] font-medium text-on-action hover:bg-action-hover"><MailPlus size={17} aria-hidden />New mail</Link>
        </div>
        <nav className="flex-1 px-2">
          {FOLDERS.map((f) => {
            const Icon = ICON[f];
            const active = f === folder;
            return (
              <Link key={f} href={`/inbox?f=${f}`} aria-current={active ? "page" : undefined}
                className={`flex h-10 items-center gap-3 px-3 text-[15px] ${active ? "bg-sidebar-selected font-medium text-ink" : "text-sidebar-text hover:bg-sidebar-hover"}`}>
                <Icon size={17} strokeWidth={1.5} aria-hidden className={active ? "text-brand-strong" : "text-sidebar-muted"} />
                <span className="flex-1">{TITLE[f]}</span>
                {counts[f] > 0 ? <span className={`text-[12px] tabular-nums ${f === "inbox" ? "bg-brand-strong px-1.5 font-medium text-white" : "text-muted"}`}>{counts[f]}</span> : null}
              </Link>
            );
          })}
        </nav>
        <Link href="/inbox/proposals" className="m-2 flex h-10 items-center gap-3 border-t border-line px-3 pt-2 text-[14px] text-sidebar-text hover:text-ink">
          <Bot size={17} strokeWidth={1.5} aria-hidden className="text-sidebar-muted" />
          <span className="flex-1">Agent proposals</span>
          {openProposals ? <span className="bg-brand-strong px-1.5 text-[12px] font-medium text-white">{openProposals}</span> : null}
        </Link>
      </aside>

      <section aria-label={TITLE[folder]} className={`${reading ? "hidden lg:flex" : "flex"} w-full shrink-0 flex-col border-r border-line lg:w-[360px]`}>
        <div className="flex items-center gap-2 border-b border-line px-4 py-3">
          <h1 className="text-[24px]">{TITLE[folder]}</h1>
          <Link href="/inbox/compose" aria-label="New mail" className="ml-auto grid size-9 place-items-center text-brand-strong md:hidden"><MailPlus size={19} aria-hidden /></Link>
        </div>
        <form className="flex items-center gap-2 border-b border-line px-4">
          <input type="hidden" name="f" value={folder} />
          <Search size={15} aria-hidden className="text-muted" />
          <input name="q" defaultValue={q} placeholder={`Search ${TITLE[folder].toLowerCase()}`} aria-label="Search mail" className="h-10 min-w-0 flex-1 bg-transparent text-[14px] text-ink outline-none placeholder:text-muted/70" />
        </form>
        <ul className="min-h-0 flex-1 overflow-y-auto">
          {rows.map((r) => (
            <li key={r.id}>
              <Link href={href({ m: r.id })} aria-current={view?.selected.id === r.id ? "true" : undefined}
                className={`block border-b border-line px-4 py-3 hover:bg-tint ${view?.selected.id === r.id ? "bg-tint" : ""}`}>
                <span className="flex items-baseline justify-between gap-3">
                  <span className={`flex min-w-0 items-center gap-2 truncate text-[14px] ${r.unread ? "font-semibold text-ink" : "text-ink"}`}>
                    {r.unread ? <span aria-label="Unread" role="img" className="size-2 shrink-0 bg-brand" /> : null}<span className="truncate">{r.who}</span>
                  </span>
                  <span className="shrink-0 text-[12px] text-muted">{listStamp(r.at, now)}</span>
                </span>
                <span className={`mt-0.5 block truncate text-[14px] ${r.unread ? "font-medium text-ink" : "text-ink/90"}`}>{r.subject}</span>
                <span className="block truncate text-[13px] text-muted">{r.snippet}</span>
              </Link>
            </li>
          ))}
          {rows.length === 0 ? <li className="p-8 text-center text-[14px] text-muted">{q ? "Nothing matches that search." : folder === "inbox" ? "Your inbox is empty." : `No mail in ${TITLE[folder]}.`}</li> : null}
        </ul>
      </section>

      <section aria-label="Mail" className={`${reading ? "flex" : "hidden lg:flex"} min-w-0 flex-1 flex-col`}>
        {view ? (
          <>
            <header className="space-y-3 border-b border-line px-6 py-4">
              <Link href={href({ m: null })} className="inline-flex items-center gap-1.5 text-[14px] text-brand-strong lg:hidden"><ArrowLeft size={15} aria-hidden />{TITLE[folder]}</Link>
              <h2 className="break-words text-[26px] leading-tight">{view.selected.subject}</h2>
              <div className="flex flex-wrap items-center gap-2">
                <Link href={`/inbox/compose?reply=${view.selected.id}`} className="inline-flex h-10 items-center gap-2 border border-line px-4 text-[14px] text-ink hover:bg-tint"><Reply size={15} aria-hidden />Reply</Link>
                {others.length > 0 || view.selected.mine ? <Link href={`/inbox/compose?reply=${view.selected.id}&all=1`} className="inline-flex h-10 items-center gap-2 border border-line px-4 text-[14px] text-ink hover:bg-tint"><ReplyAll size={15} aria-hidden />Reply all</Link> : null}
                {view.folder !== "sent" ? (
                  <form action={view.folder === "archive" || view.folder === "trash" ? moveMailAction.bind(null, view.selected.id, "inbox", folder) : moveMailAction.bind(null, view.selected.id, "archive", folder)}>
                    <button type="submit" className="inline-flex h-10 items-center gap-2 border border-line px-4 text-[14px] text-ink hover:bg-tint"><Archive size={15} aria-hidden />{view.folder === "inbox" ? "Archive" : "Move to inbox"}</button>
                  </form>
                ) : null}
                {view.folder !== "sent" && view.folder !== "trash" ? (
                  <form action={markUnreadAction.bind(null, view.selected.id, folder)}><button type="submit" className="inline-flex h-10 items-center border border-line px-4 text-[14px] text-ink hover:bg-tint">Mark unread</button></form>
                ) : null}
                {view.folder !== "trash" ? (
                  <form action={moveMailAction.bind(null, view.selected.id, "trash", folder)}><button type="submit" className="inline-flex h-10 items-center gap-2 bg-danger px-4 text-[14px] text-white hover:bg-[#98201f]"><Trash2 size={15} aria-hidden />Delete</button></form>
                ) : null}
              </div>
            </header>
            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-6 py-5">
              <p className="text-[13px] text-muted">{view.thread.length > 1 ? `${view.thread.length} messages in this conversation` : dayLabel(view.selected.at, now)}</p>
              {(view.thread.some((t) => t.id === view.selected.id) ? view.thread : [view.selected]).map((m) => <Message key={m.id} m={m} open={m.id === view.selected.id} />)}
            </div>
          </>
        ) : (
          <div className="grid flex-1 place-items-center p-8 text-center text-muted"><div><InboxIcon size={30} strokeWidth={1.3} className="mx-auto mb-3" aria-hidden /><p>Select a mail to read it.</p></div></div>
        )}
      </section>
    </div>
  );
}
