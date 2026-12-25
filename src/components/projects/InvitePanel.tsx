"use client";
import { UserPlus } from "lucide-react";
import { useState, useTransition } from "react";
import { inviteAction } from "@/app/(app)/projects/actions";
import { InviteePicker, type Person } from "@/components/projects/InviteePicker";

export function InvitePanel({ projectId, people }: { projectId: string; people: Person[] }) {
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<{ userId: string; roleTitle?: string }[]>([]);
  const [message, setMessage] = useState("");
  const [pending, start] = useTransition();
  const [result, setResult] = useState<{ error?: string; ok?: string }>({});
  const send = () => start(async () => { const r = await inviteAction(projectId, picked, message); setResult(r); if (r.ok) { setOpen(false); setPicked([]); setMessage(""); } });
  return (
    <div className="flex flex-col gap-3">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="inline-flex h-10 w-fit items-center gap-2 rounded-control border border-line px-4 text-[15px] text-ink hover:bg-tint"><UserPlus size={16} aria-hidden />Invite people</button>
      {open ? (
        <div className="flex max-w-[720px] flex-col gap-3 rounded-card border border-line p-4">
          <InviteePicker people={people} name="invitees-panel" onChange={setPicked} />
          <textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={2} maxLength={1000} aria-label="Note to the people you invite" placeholder="Note (optional)" className="rounded-control border border-line bg-surface px-3 py-2 text-[15px]" />
          <button type="button" disabled={pending || picked.length === 0} onClick={send} className="inline-flex h-10 w-fit items-center rounded-control bg-action px-4 text-[15px] font-medium text-on-action hover:bg-action-hover disabled:bg-chip disabled:text-muted">{pending ? "Sending…" : "Send requests"}</button>
        </div>
      ) : null}
      {result.error ? <p role="alert" className="text-[13px] text-danger">{result.error}</p> : null}
      {result.ok ? <p role="status" className="text-[13px] text-success">{result.ok}</p> : null}
    </div>
  );
}
