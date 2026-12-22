import { Suspense } from "react";
import { CardFrame } from "@/components/layout/frames";
import { Megaphone, Plus } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { DecideAnnouncement } from "@/components/announcements/DecideAnnouncement";
import { MarkRead } from "@/components/announcements/MarkRead";
import { Card } from "@/components/ui/Card";
import { NoAccess } from "@/components/ui/NoAccess";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusPill } from "@/components/ui/Status";
import { fmtDateTime } from "@/lib/format";
import { listAnnouncements, type AnnouncementView } from "@/server/announcements";
import { allowed } from "@/server/page-access";

export const instant = false;

function Item({ a, children }: { a: AnnouncementView; children?: React.ReactNode }) {
  return (
    <li className="py-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="flex items-center gap-2 text-[16px] font-semibold text-ink">
            {a.unread ? <span className="size-2 shrink-0 rounded-full bg-brand" role="img" aria-label="Unread" /> : null}
            <span className="break-words">{a.title}</span>
          </h3>
          <p className="text-[13px] text-muted">{a.author} · <time dateTime={a.at}>{fmtDateTime(a.at)}</time></p>
        </div>
        {a.state === "PENDING" ? <StatusPill tone="warning">Waiting for approval</StatusPill> : a.state === "REJECTED" ? <StatusPill tone="danger">Not approved</StatusPill> : null}
      </div>
      <p className="mt-2 whitespace-pre-wrap break-words text-[15px] leading-6 text-ink">{a.body}</p>
      {a.state === "REJECTED" && a.decisionNote ? <p className="mt-2 text-[14px] text-danger">Reason: {a.decisionNote}</p> : null}
      {children}
    </li>
  );
}

// The title and a card frame are on screen at once; only what is inside waits for the database.
export default function AnnouncementsPage({ searchParams }: { searchParams: Promise<{ submitted?: string }> }) {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Announcements" action={<Link href="/announcements/new" className="inline-flex h-11 items-center gap-2 rounded-control bg-action px-4 text-[15px] font-medium text-on-action hover:bg-action-hover"><Plus size={16} aria-hidden />New announcement</Link>} />
      <Suspense fallback={<CardFrame />}><AnnouncementsPageBody searchParams={searchParams} /></Suspense>
    </div>
  );
}

async function AnnouncementsPageBody({ searchParams }: { searchParams: Promise<{ submitted?: string }> }) {
  await connection();
  if (!(await allowed("announcements.submit"))) return <NoAccess />;
  const [{ published, waiting, mine, unread }, sp] = await Promise.all([listAnnouncements(), searchParams]);
  return (
    <div className="flex flex-col gap-6">
      <MarkRead ids={published.filter((a) => a.unread).map((a) => a.id)} />
      {sp.submitted ? <p role="status" className="rounded-card border border-line bg-tint p-3 text-[15px] text-ink">Submitted. An admin will review it before it is shown to everyone.</p> : null}
      {waiting.length ? (
        <Card>
          <h2 className="mb-1 text-[17px] font-semibold text-ink">Waiting for approval <span className="font-normal text-muted tabular-nums">({waiting.length})</span></h2>
          <ul className="divide-y divide-line">{waiting.map((a) => <Item key={a.id} a={a}><DecideAnnouncement id={a.id} /></Item>)}</ul>
        </Card>
      ) : null}
      {mine.length ? (
        <Card>
          <h2 className="mb-1 text-[17px] font-semibold text-ink">Your submissions</h2>
          <ul className="divide-y divide-line">{mine.map((a) => <Item key={a.id} a={a} />)}</ul>
        </Card>
      ) : null}
      <Card>
        <h2 className="mb-1 flex items-center gap-2 text-[17px] font-semibold text-ink"><Megaphone size={18} aria-hidden className="text-brand-strong" />Company announcements {unread ? <span className="rounded-full bg-tint px-2 py-0.5 text-[12px] font-medium text-brand-strong">{unread} new</span> : null}</h2>
        {published.length ? <ul className="divide-y divide-line">{published.map((a) => <Item key={a.id} a={a} />)}</ul> : <p className="py-3 text-muted">Nothing has been announced yet.</p>}
      </Card>
    </div>
  );
}
