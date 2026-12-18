"use client";
// A people picker: type to filter, Enter or click to add, chips to remove. Posts one hidden field per person.
import { X } from "lucide-react";
import { useId, useRef, useState } from "react";

export type Person = { id: string; name: string; title: string | null };

export function RecipientPicker({ name, label, people, initial = [] }: { name: "to" | "cc"; label: string; people: Person[]; initial?: string[] }) {
  const [chosen, setChosen] = useState<string[]>(initial);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const list = useId();
  const byId = new Map(people.map((p) => [p.id, p]));
  const needle = q.trim().toLowerCase();
  const matches = people.filter((p) => !chosen.includes(p.id) && `${p.name} ${p.title ?? ""}`.toLowerCase().includes(needle)).slice(0, 8);
  const add = (id: string) => { setChosen((c) => [...c, id]); setQ(""); input.current?.focus(); };

  return (
    <div className="relative">
      <div className="flex items-start gap-3">
        <span className="w-10 shrink-0 pt-2.5 text-[14px] text-muted">{label}</span>
        <div className="min-w-0 flex-1 border-b border-line focus-within:border-brand" onClick={() => input.current?.focus()}>
          <div className="flex flex-wrap items-center gap-1.5 py-1.5">
            {chosen.map((id) => (
              <span key={id} className="inline-flex items-center gap-1 bg-tint py-1 pl-2.5 pr-1 text-[14px] text-ink">
                {byId.get(id)?.name ?? "Unknown"}
                <button type="button" aria-label={`Remove ${byId.get(id)?.name ?? "person"}`} onClick={() => setChosen((c) => c.filter((x) => x !== id))} className="grid size-5 place-items-center text-muted hover:text-ink"><X size={13} aria-hidden /></button>
                <input type="hidden" name={name} value={id} />
              </span>
            ))}
            <input
              ref={input} value={q} onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 120)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && open && matches[0]) { e.preventDefault(); add(matches[0].id); }
                else if (e.key === "Backspace" && !q && chosen.length) setChosen((c) => c.slice(0, -1));
                else if (e.key === "Escape") setOpen(false);
              }}
              role="combobox" aria-expanded={open && matches.length > 0} aria-controls={list} aria-label={`${label}: add a person`} autoComplete="off"
              placeholder={chosen.length ? "" : "Add a person"} className="min-w-[140px] flex-1 bg-transparent py-1 text-[15px] text-ink outline-none placeholder:text-muted/70"
            />
          </div>
        </div>
      </div>
      {open && matches.length > 0 ? (
        <ul id={list} role="listbox" className="absolute left-[52px] right-0 z-20 mt-1 max-h-60 overflow-auto border border-line bg-surface shadow-float">
          {matches.map((p) => (
            <li key={p.id} role="option" aria-selected={false}>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => add(p.id)} className="flex w-full items-baseline justify-between gap-3 px-3 py-2 text-left text-[14px] hover:bg-tint">
                <span className="text-ink">{p.name}</span><span className="truncate text-[12px] text-muted">{p.title}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
