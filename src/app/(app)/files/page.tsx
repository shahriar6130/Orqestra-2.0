import { Download, FileText, FolderOpen, Trash2 } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { FileUploader } from "@/components/files/FileUploader";
import { AutoRefresh } from "@/components/mail/AutoRefresh";
import { NoAccess } from "@/components/ui/NoAccess";
import { PageHeader } from "@/components/ui/PageHeader";
import { humanSize } from "@/lib/file-share";
import { listStamp } from "@/lib/mail-format";
import { canSee } from "@/lib/roles";
import { getSignedInUser } from "@/server/current-user";
import { fileSharingReady, listShared } from "@/server/file-share";
import { listPeople } from "@/server/messages";
import { allowed } from "@/server/page-access";
import { removeFileAction } from "./actions";

export const instant = false;

export default async function FilesPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  await connection();
  if (!(await allowed("files.share"))) return <NoAccess />;
  const me = await getSignedInUser();
  const ready = fileSharingReady();
  const tab = (await searchParams).tab === "sent" ? "sent" : "received";
  const now = new Date();
  const [people, items] = ready ? await Promise.all([listPeople(), listShared(tab)]) : [[], []];
  const tabs = [["received", "Received"], ["sent", "Shared by me"]] as const;
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="File share" description="Send files to colleagues. They are stored on the company FTP server." />
      {!ready ? (
        <div className="flex flex-col items-start gap-3 border border-line bg-surface/70 p-8">
          <FolderOpen size={30} strokeWidth={1.3} aria-hidden className="text-brand-strong" />
          <h2 className="text-[20px]">File sharing is not set up yet</h2>
          <p className="max-w-[56ch] text-[15px] text-muted">It needs an FTP server to keep the files. {me && canSee("settings", me.role) ? "Add one in Settings, then come back." : "Ask a Super Admin to add one in Settings."}</p>
          {me && canSee("settings", me.role) ? <Link href="/settings" className="inline-flex h-11 items-center bg-action px-5 text-[15px] font-medium text-on-action hover:bg-action-hover">Open Settings</Link> : null}
        </div>
      ) : (
        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
          <AutoRefresh />
          <section aria-labelledby="share-heading" className="border border-line bg-surface/70 p-6">
            <h2 id="share-heading" className="mb-5 text-[20px]">Share a file</h2>
            <FileUploader people={people} />
          </section>
          <section aria-label="Files" className="border border-line bg-surface/70">
            <div role="tablist" className="flex border-b border-line px-2">
              {tabs.map(([key, label]) => (
                <Link key={key} href={`/files?tab=${key}`} role="tab" aria-selected={tab === key} className={`px-4 py-3.5 text-[15px] ${tab === key ? "border-b-2 border-brand-strong font-medium text-ink" : "text-muted hover:text-ink"}`}>{label}</Link>
              ))}
            </div>
            <ul>
              {items.map((f) => (
                <li key={f.id} className="flex items-start gap-4 border-b border-line px-5 py-4 last:border-b-0">
                  <FileText size={24} strokeWidth={1.3} aria-hidden className="mt-0.5 shrink-0 text-brand-strong" />
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-2 text-[15px] font-medium text-ink">{f.unseen ? <span role="img" aria-label="New" className="size-2 shrink-0 bg-brand" /> : null}<span className="truncate">{f.name}</span></p>
                    <p className="text-[13px] text-muted">{f.who} · {humanSize(f.size)} · {listStamp(f.at, now)}</p>
                    {f.note ? <p className="mt-1 whitespace-pre-wrap break-words text-[14px] text-ink/90">{f.note}</p> : null}
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <a href={`/api/share/${f.id}`} download className="inline-flex h-9 items-center gap-1.5 border border-line px-3 text-[14px] text-ink hover:bg-tint"><Download size={15} aria-hidden />Download</a>
                    {tab === "sent" ? <form action={removeFileAction.bind(null, f.id)}><button type="submit" aria-label={`Remove ${f.name}`} className="inline-flex h-9 items-center gap-1.5 bg-danger px-3 text-[14px] text-white hover:bg-[#98201f]"><Trash2 size={15} aria-hidden />Remove</button></form> : null}
                  </div>
                </li>
              ))}
              {items.length === 0 ? <li className="p-10 text-center text-[14px] text-muted">{tab === "sent" ? "You haven't shared any files yet." : "Nothing has been shared with you yet."}</li> : null}
            </ul>
          </section>
        </div>
      )}
    </div>
  );
}
