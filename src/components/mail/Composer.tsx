"use client";
// The reply box under a conversation. Enter sends, Shift+Enter makes a new line.
import { Send } from "lucide-react";
import { useActionState, useRef } from "react";
import { replyAction, type SendState } from "@/app/(app)/inbox/message-actions";
import { BODY_MAX } from "@/lib/mail-format";

export function Composer({ threadId, toLabel }: { threadId: string; toLabel: string }) {
  const [state, action, pending] = useActionState<SendState, FormData>(replyAction.bind(null, threadId), {});
  const form = useRef<HTMLFormElement>(null);
  return (
    <form ref={form} key={state.sent ?? 0} action={action} className="border-t border-line px-6 py-4">
      <p className="mb-2 text-[13px] text-muted">Replying to <span className="text-ink">{toLabel}</span></p>
      <div className="flex items-end gap-3">
        <label htmlFor="reply-body" className="sr-only">Message</label>
        <textarea id="reply-body" name="body" required rows={2} maxLength={BODY_MAX} placeholder="Write a message" autoFocus
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); form.current?.requestSubmit(); } }}
          className="max-h-40 min-h-[52px] flex-1 resize-none border border-line bg-white/70 px-3 py-3 text-[15px] leading-6 text-ink outline-none placeholder:text-muted/70 focus:border-brand" />
        <button type="submit" disabled={pending} className="inline-flex h-[52px] items-center gap-2 bg-action px-5 text-[15px] font-medium text-on-action disabled:bg-chip disabled:text-muted"><Send size={16} aria-hidden />Send</button>
      </div>
      {state.error ? <p role="alert" className="mt-2 text-[13px] text-danger">{state.error}</p> : null}
    </form>
  );
}
