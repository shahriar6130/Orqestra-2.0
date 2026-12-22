"use client";
// Writing a new message. The left side picks people by department (a person at a time, or the whole department);
// the right side always shows exactly who will receive it, grouped by department, before anything is sent.
import { Building2, Plus, Search, Send, Users, X } from "lucide-react";
import { useActionState, useMemo, useState } from "react";
import { newMessageAction, type SendState } from "@/app/(app)/inbox/message-actions";
import { BODY_MAX, RECIPIENTS_MAX } from "@/lib/mail-format";

export type Person = { id: string; name: string; title: string | null; department: string | null };
const NONE = "No department";
const group = (people: Person[]) => {
  const map = new Map<string, Person[]>();
  for (const p of people) map.set(p.department ?? NONE, [...(map.get(p.department ?? NONE) ?? []), p]);
  return [...map.entries()].sort(([a], [b]) => (a === NONE ? 1 : b === NONE ? -1 : a.localeCompare(b)));
};

export function NewMessage({ people, initial = [] }: { people: Person[]; initial?: string[] }) {
  const [state, action, pending] = useActionState<SendState, FormData>(newMessageAction, {});
  const [chosen, setChosen] = useState<string[]>(initial);
  const [q, setQ] = useState("");
  const [body, setBody] = useState("");
  const byId = useMemo(() => new Map(people.map((p) => [p.id, p])), [people]);
  const needle = q.trim().toLowerCase();
  const shown = people.filter((p) => !needle || `${p.name} ${p.title ?? ""} ${p.department ?? ""}`.toLowerCase().includes(needle));
  const toggle = (id: string) => setChosen((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]));
  const addAll = (list: Person[]) => setChosen((c) => [...new Set([...c, ...list.map((p) => p.id)])]);
  const dropAll = (list: Person[]) => setChosen((c) => c.filter((id) => !list.some((p) => p.id === id)));
  const picked = chosen.map((id) => byId.get(id)).filter((p): p is Person => Boolean(p));
  const pickedGroups = group(picked);
  const summary = picked.length === 0 ? "Nobody chosen yet" : `${picked.length} ${picked.length === 1 ? "person" : "people"} in ${pickedGroups.length} ${pickedGroups.length === 1 ? "department" : "departments"}`;

  return (
    <form action={action} className="grid min-h-0 flex-1 grid-cols-1 overflow-hidden lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      {chosen.map((id) => <input key={id} type="hidden" name="to" value={id} />)}

      <section aria-label="Choose people" className="flex min-h-0 flex-col border-b border-line lg:border-b-0 lg:border-r">
        <div className="flex items-center gap-2 border-b border-line px-6">
          <Search size={15} aria-hidden className="text-muted" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a person or department" aria-label="Search people" className="h-11 min-w-0 flex-1 bg-transparent text-[15px] text-ink outline-none placeholder:text-muted/70" />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {group(shown).map(([dept, list]) => {
            const all = list.every((p) => chosen.includes(p.id));
            return (
              <div key={dept} className="border-b border-line">
                <div className="flex items-center gap-2 bg-tint px-6 py-2">
                  <Building2 size={15} aria-hidden className="text-brand-strong" />
                  <span className="flex-1 text-[14px] font-medium text-ink">{dept} <span className="font-normal text-muted">({list.length})</span></span>
                  <button type="button" onClick={() => (all ? dropAll(list) : addAll(list))} className="inline-flex h-8 items-center gap-1.5 border border-line bg-white px-2.5 text-[13px] text-ink">
                    {all ? <><X size={13} aria-hidden />Remove all</> : <><Users size={13} aria-hidden />Add whole department</>}
                  </button>
                </div>
                <ul>
                  {list.map((p) => {
                    const on = chosen.includes(p.id);
                    return (
                      <li key={p.id}>
                        <button type="button" onClick={() => toggle(p.id)} aria-pressed={on} className="flex w-full items-center gap-3 px-6 py-2.5 text-left text-[14px]">
                          <span className={`grid size-5 shrink-0 place-items-center border ${on ? "border-brand-strong bg-brand-strong text-white" : "border-line"}`}>{on ? "✓" : null}</span>
                          <span className="min-w-0 flex-1 truncate">{p.name}</span>
                          <span className="truncate text-[12px] opacity-75">{p.title}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
          {shown.length === 0 ? <p className="p-8 text-center text-[14px] text-muted">Nobody matches that search.</p> : null}
        </div>
      </section>

      <section aria-label="Message" className="flex min-h-0 flex-col">
        <div className="border-b border-line px-6 py-4">
          <p className="text-[13px] text-muted">Sending to</p>
          <p className="text-[17px] font-medium text-ink">{summary}</p>
          {picked.length > RECIPIENTS_MAX ? <p role="alert" className="mt-1 text-[13px] text-danger">Choose at most {RECIPIENTS_MAX} people.</p> : null}
          <div className="mt-3 max-h-44 space-y-3 overflow-y-auto">
            {pickedGroups.map(([dept, list]) => (
              <div key={dept}>
                <p className="mb-1 flex items-center gap-1.5 text-[12px] font-medium uppercase tracking-wide text-brand-strong"><Building2 size={13} aria-hidden />{dept}</p>
                <ul className="flex flex-wrap gap-1.5">
                  {list.map((p) => (
                    <li key={p.id} className="inline-flex items-center gap-1 bg-tint py-1 pl-2.5 pr-1 text-[14px] text-ink">
                      {p.name}{p.title ? <span className="text-[12px] text-muted">· {p.title}</span> : null}
                      <button type="button" aria-label={`Remove ${p.name}`} onClick={() => toggle(p.id)} className="grid size-5 place-items-center text-muted"><X size={13} aria-hidden /></button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            {picked.length === 0 ? <p className="flex items-center gap-2 text-[14px] text-muted"><Plus size={14} aria-hidden />Pick people or a whole department on the left.</p> : null}
          </div>
        </div>
        <label htmlFor="new-body" className="sr-only">Message</label>
        <textarea id="new-body" name="body" required value={body} onChange={(e) => setBody(e.target.value)} maxLength={BODY_MAX} placeholder="Write your message"
          className="min-h-[160px] flex-1 resize-none bg-transparent px-6 py-5 text-[15px] leading-7 text-ink outline-none placeholder:text-muted/70" />
        <div className="flex flex-wrap items-center gap-3 border-t border-line px-6 py-4">
          <button type="submit" disabled={pending || picked.length === 0 || !body.trim()} className="inline-flex h-11 items-center gap-2 bg-action px-5 text-[15px] font-medium text-on-action disabled:bg-chip disabled:text-muted"><Send size={16} aria-hidden />{picked.length > 1 ? `Send to ${picked.length} people` : "Send"}</button>
          <span className="ml-auto text-[12px] tabular-nums text-muted">{body.length.toLocaleString("en-US")} / {BODY_MAX.toLocaleString("en-US")}</span>
          {state.error ? <p role="alert" className="w-full text-[13px] text-danger">{state.error}</p> : null}
        </div>
      </section>
    </form>
  );
}
