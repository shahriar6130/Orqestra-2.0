"use client";
import { Send } from "lucide-react";
import Link from "next/link";
import { useActionState, useState } from "react";
import { sendMailAction, type SendState } from "@/app/(app)/inbox/mail-actions";
import { RecipientPicker, type Person } from "@/components/mail/RecipientPicker";
import { BODY_MAX } from "@/lib/mail-format";

export function ComposeForm({ people, replyToId, initial }: { people: Person[]; replyToId: string | null; initial: { to: string[]; cc: string[]; subject: string; body: string } }) {
  const [state, action, pending] = useActionState<SendState, FormData>(sendMailAction.bind(null, replyToId), {});
  const [showCc, setShowCc] = useState(initial.cc.length > 0);
  const [body, setBody] = useState(initial.body);
  return (
    <form action={action} className="flex min-h-0 flex-1 flex-col">
      <div className="space-y-1 border-b border-line px-6 py-3">
        <RecipientPicker name="to" label="To" people={people} initial={initial.to} />
        {showCc ? <RecipientPicker name="cc" label="Cc" people={people} initial={initial.cc} /> : (
          <button type="button" onClick={() => setShowCc(true)} className="ml-[68px] text-[13px] text-brand-strong underline underline-offset-4">Add Cc</button>
        )}
        <div className="flex items-center gap-3">
          <label htmlFor="mail-subject" className="w-14 shrink-0 text-[14px] text-muted">Subject</label>
          <input id="mail-subject" name="subject" defaultValue={initial.subject} maxLength={200} autoComplete="off" className="min-w-0 flex-1 border-b border-line bg-transparent py-2 text-[15px] text-ink outline-none focus:border-brand" />
        </div>
      </div>
      <label htmlFor="mail-body" className="sr-only">Message</label>
      <textarea id="mail-body" name="body" required value={body} onChange={(e) => setBody(e.target.value)} maxLength={BODY_MAX} placeholder="Write your message"
        className="min-h-[260px] flex-1 resize-none bg-transparent px-6 py-5 text-[15px] leading-7 text-ink outline-none placeholder:text-muted/70" />
      <div className="flex flex-wrap items-center gap-3 border-t border-line px-6 py-4">
        <button type="submit" disabled={pending} className="inline-flex h-11 items-center gap-2 bg-action px-5 text-[15px] font-medium text-on-action hover:bg-action-hover disabled:bg-chip disabled:text-muted"><Send size={16} aria-hidden />{pending ? "Sending…" : "Send"}</button>
        <Link href="/inbox" className="inline-flex h-11 items-center bg-danger px-5 text-[15px] font-medium text-white hover:bg-[#98201f]">Discard</Link>
        <span className="ml-auto text-[12px] tabular-nums text-muted">{body.length.toLocaleString("en-US")} / {BODY_MAX.toLocaleString("en-US")}</span>
        {state.error ? <p role="alert" className="w-full text-[13px] text-danger">{state.error}</p> : null}
      </div>
    </form>
  );
}
