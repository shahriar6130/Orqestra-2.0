"use client";
// "Ask Orqi": a chat that sits on every page for every signed-in person. It answers from the person's own data (and, for HR
// Admin and Super Admin, the whole company's), by looking things up read-only. It never changes anything.
import { ArrowUp, Sparkles, X } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { askAssistant } from "@/app/(app)/assistant/actions";
import { DotsLoader } from "@/components/ui/DotsLoader";
import { toolLabel } from "@/lib/assistant-labels";

type Role = "SUPER_ADMIN" | "ADMIN" | "EMPLOYEE";
type Msg = { role: "USER" | "ASSISTANT"; text: string; used?: string[]; error?: boolean };

const SUGGESTIONS = {
  EMPLOYEE: ["How many leave days do I have left?", "Did I check in today?", "What tasks are waiting for me?", "What are the next holidays?"],
  ADMIN: ["Who is late today?", "Show pending leave requests", "Give me a company overview", "Which tasks are overdue?"],
  SUPER_ADMIN: ["Give me a company overview", "Who is late today?", "Show open jobs and candidates", "Who is leaving soon?"],
} as const;

export function ChatView({ role, name, onEscape, className = "" }: { role: Role; name: string; onEscape?: () => void; className?: string }) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [busy, startBusy] = useTransition();
  const end = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);

  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [msgs, busy]);
  useEffect(() => { input.current?.focus(); }, []);
  useEffect(() => {
    if (!onEscape) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onEscape(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onEscape]);

  function send(q: string) {
    const question = q.trim();
    if (!question || busy) return;
    const history = msgs.filter((m) => !m.error).map((m) => ({ role: m.role, text: m.text }));
    setMsgs((m) => [...m, { role: "USER", text: question }]);
    setText("");
    startBusy(async () => {
      const r = await askAssistant({ question, history });
      setMsgs((m) => [...m, r.ok ? { role: "ASSISTANT", text: r.text, used: r.used } : { role: "ASSISTANT", text: r.error, error: true }]);
    });
  }

  return (
    <div className={`flex min-h-0 flex-1 flex-col ${className}`}>
    <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4" aria-live="polite">
      {msgs.length === 0 ? (
        <div className="space-y-3">
          <p className="text-[15px] leading-6 text-ink">Hi {name.split(" ")[0]}. Ask me about {role === "EMPLOYEE" ? "your attendance, leave, tasks and company information" : "your own work, or anything across the company: attendance, leave, tasks, people, hiring and exits"}. I only read; I never change anything.</p>
          <div className="flex flex-wrap gap-2">
            {SUGGESTIONS[role].map((s) => (
              <button key={s} type="button" onClick={() => send(s)} className="border border-line px-3 py-1.5 text-left text-[13px] text-ink hover:bg-tint" style={{ borderRadius: "var(--radius-control)" }}>{s}</button>
            ))}
          </div>
        </div>
      ) : null}
      {msgs.map((m, i) => (
        <div key={i} className={m.role === "USER" ? "flex justify-end" : "flex justify-start"}>
          <div className={`max-w-[88%] px-3.5 py-2.5 text-[14.5px] leading-6 ${m.role === "USER" ? "bg-action text-on-action" : m.error ? "border border-danger text-danger" : "bg-tint text-ink"}`} style={{ borderRadius: "var(--radius-card)" }}>
            <p className="whitespace-pre-wrap break-words">{m.text}</p>
            {m.used?.length ? <p className="mt-2 border-t border-line pt-1.5 text-[12px] text-muted">Looked at: {[...new Set(m.used)].map(toolLabel).join(", ")}</p> : null}
          </div>
        </div>
      ))}
      {busy ? <div className="flex justify-start"><div className="bg-tint px-4 py-3" style={{ borderRadius: "var(--radius-card)" }}><DotsLoader label="Looking it up" /></div></div> : null}
      <div ref={end} />
    </div>

    <form className="flex items-end gap-2 border-t border-line p-3" onSubmit={(e) => { e.preventDefault(); send(text); }}>
      <textarea ref={input} value={text} onChange={(e) => setText(e.target.value)} rows={1} maxLength={800} aria-label="Ask a question" placeholder="Ask a question"
        onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(text); } }}
        className="max-h-28 min-h-11 flex-1 resize-none border border-line bg-surface px-3 py-2.5 text-[15px] text-ink outline-none focus:border-brand" style={{ borderRadius: "var(--radius-control)" }} />
      <button type="submit" disabled={busy || !text.trim()} aria-label="Send" className="inline-flex size-11 shrink-0 items-center justify-center bg-action text-on-action hover:bg-action-hover disabled:opacity-50" style={{ borderRadius: "var(--radius-control)" }}><ArrowUp size={19} aria-hidden /></button>
    </form>
    </div>
  );
}

export function AssistantPanel({ role, name }: { role: Role; name: string }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const close = () => setOpen(false);
  if (pathname === "/assistant" || pathname.startsWith("/assistant/")) return null; // the Orqi page is the chat itself
  return (
    <>
      {!open ? (
        <button type="button" onClick={() => setOpen(true)} aria-label="Ask Orqi, the assistant"
          className="fixed bottom-20 right-4 z-40 inline-flex h-12 items-center gap-2 bg-action px-4 text-[15px] font-medium text-on-action shadow-lg transition-colors duration-fast hover:bg-action-hover md:bottom-6 md:right-6"
          style={{ borderRadius: "var(--radius-card)" }}>
          <Sparkles size={18} aria-hidden /> Ask Orqi
        </button>
      ) : null}
      {open ? (
        <section role="dialog" aria-label="Orqi, the assistant"
          className="fixed bottom-4 right-4 z-50 flex h-[min(640px,calc(100dvh-2rem))] w-[min(420px,calc(100vw-2rem))] flex-col overflow-hidden border border-line bg-surface shadow-2xl md:bottom-6 md:right-6"
          style={{ borderRadius: "var(--radius-card)" }}>
          <header className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
            <OrqiTitle role={role} />
            <button type="button" onClick={close} aria-label="Close the assistant" className="inline-flex size-9 items-center justify-center text-ink hover:bg-tint"><X size={18} aria-hidden /></button>
          </header>
          <ChatView role={role} name={name} onEscape={close} />
        </section>
      ) : null}
    </>
  );
}

export function OrqiTitle({ role }: { role: Role }) {
  return (
    <div className="flex items-center gap-2.5">
      <span aria-hidden className="grid size-8 place-items-center bg-action text-on-action" style={{ borderRadius: "var(--radius-control)" }}><Sparkles size={16} /></span>
      <div>
        <p className="text-[16px] font-semibold leading-tight text-ink">Orqi</p>
        <p className="text-[12px] leading-tight text-muted">{role === "EMPLOYEE" ? "Knows your own data" : "Knows the whole company"} · read only</p>
      </div>
    </div>
  );
}
