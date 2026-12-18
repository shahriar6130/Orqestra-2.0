"use client";
// One smooth surface: the thread and its composer share state, so a sent message appears at once
// (optimistically) and settles when the server confirms. No box inside a box.
import { SendHorizonal } from "lucide-react";
import { useActionState, useEffect, useLayoutEffect, useOptimistic, useRef } from "react";
import { sendMessageAction, type SendState } from "@/app/(app)/inbox/message-actions";
import { MESSAGE_MAX } from "@/lib/messaging";

export type ChatItem = { id: string; mine: boolean; sender: string; body: string; time: string; day: string; divider: boolean; pending?: boolean };

const clock = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dhaka", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

export function ChatPane({ conversationId, name, items }: { conversationId: string; name: string; items: ChatItem[] }) {
  const [state, send] = useActionState<SendState, FormData>(sendMessageAction.bind(null, conversationId), {});
  const [shown, addOptimistic] = useOptimistic(items, (current: ChatItem[], body: string) => [
    ...current,
    { id: `pending-${current.length}`, mine: true, sender: "You", body, time: clock.format(new Date()), day: "Today", divider: false, pending: true },
  ]);
  const scroller = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const area = useRef<HTMLTextAreaElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const last = useRef("");

  // Follow new messages only while the reader is already at the bottom.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el && stick.current) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [shown.length]);
  useEffect(() => { const el = scroller.current; if (el) el.scrollTop = el.scrollHeight; }, [conversationId]);
  // A failed send puts the words back instead of losing them.
  useEffect(() => { if (state.error && area.current && !area.current.value) { area.current.value = last.current; grow(area.current); } }, [state.error]);

  function grow(el: HTMLTextAreaElement) { el.style.height = "auto"; el.style.height = `${Math.min(el.scrollHeight, 160)}px`; }

  return (
    <>
      <div ref={scroller} onScroll={(e) => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80; }} className="flex-1 overflow-y-auto px-5 py-5 [scrollbar-gutter:stable]">
        <ol className="flex flex-col gap-1">
          {shown.map((m) => (
            <li key={m.id} className="flex flex-col">
              {m.divider ? <p className="my-4 self-center text-[12px] tracking-wide text-muted">{m.day}</p> : null}
              <div className={`max-w-[78%] ${m.mine ? "self-end" : "self-start"}`}>
                <p className={`px-0.5 pb-0.5 text-[12px] text-muted ${m.mine ? "text-right" : ""}`}>{m.mine ? "You" : m.sender} · {m.pending ? "sending" : m.time}</p>
                <p className={`whitespace-pre-wrap break-words px-3.5 py-2 text-[15px] leading-6 transition-opacity duration-base ${m.mine ? "bg-action text-on-action" : "bg-chip/80 text-ink"} ${m.pending ? "opacity-60" : "opacity-100"}`}>{m.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
      <form ref={form} className="px-4 pb-4 pt-2"
        action={(fd) => {
          const body = String(fd.get("body") ?? "").trim();
          if (!body) return;
          last.current = body;
          stick.current = true;
          addOptimistic(body);
          form.current?.reset();
          if (area.current) area.current.style.height = "auto";
          send(fd);
        }}>
        {state.error ? <p role="alert" className="mb-2 text-[13px] text-danger">{state.error}</p> : null}
        <div className="flex items-end gap-1 border border-line bg-white/60 transition-colors duration-fast focus-within:border-brand">
          <label htmlFor="msg-body" className="sr-only">Message {name}</label>
          <textarea
            id="msg-body" ref={area} name="body" rows={1} maxLength={MESSAGE_MAX} required placeholder={`Message ${name}`}
            onInput={(e) => grow(e.currentTarget)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); form.current?.requestSubmit(); } }}
            className="max-h-40 min-h-11 flex-1 resize-none bg-transparent px-3.5 py-3 text-[15px] leading-5 text-ink outline-none placeholder:text-muted/70"
          />
          <button type="submit" aria-label="Send message" className="m-1 grid size-9 shrink-0 place-items-center bg-action text-on-action transition-colors duration-fast hover:bg-action-hover active:scale-95"><SendHorizonal size={16} aria-hidden /></button>
        </div>
      </form>
    </>
  );
}
