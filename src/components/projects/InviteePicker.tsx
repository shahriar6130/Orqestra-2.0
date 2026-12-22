"use client";
// Chooses the people to invite and, optionally, what each will do. The choice travels as JSON in a hidden field or through onChange.
import { Search } from "lucide-react";
import { useMemo, useState } from "react";

export type Person = { id: string; name: string; title: string | null; department: string | null; inProject?: string | null };
const field = "w-full rounded-control border border-line bg-surface px-3 text-[15px] text-ink outline-none focus:border-brand";

export function InviteePicker({ people, name = "invitees", onChange }: { people: Person[]; name?: string; onChange?: (v: { userId: string; roleTitle?: string }[]) => void }) {
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<Record<string, string>>({});
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return people.filter((p) => !needle || `${p.name} ${p.title ?? ""} ${p.department ?? ""}`.toLowerCase().includes(needle)).slice(0, 80);
  }, [people, q]);
  const value = Object.entries(picked).map(([userId, roleTitle]) => ({ userId, ...(roleTitle.trim() ? { roleTitle: roleTitle.trim() } : {}) }));
  const set = (next: Record<string, string>) => { setPicked(next); onChange?.(Object.entries(next).map(([userId, roleTitle]) => ({ userId, ...(roleTitle.trim() ? { roleTitle: roleTitle.trim() } : {}) }))); };
  const toggle = (id: string) => { const n = { ...picked }; if (id in n) delete n[id]; else n[id] = ""; set(n); };
  return (
    <div className="flex flex-col gap-3">
      <input type="hidden" name={name} value={JSON.stringify(value)} />
      <div className="relative">
        <Search size={16} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name, job title or department" aria-label="Search people" className={`${field} h-11 pl-9`} />
      </div>
      <ul className="max-h-[320px] divide-y divide-line overflow-y-auto rounded-card border border-line" aria-label="People to invite">
        {shown.map((p) => {
          const blocked = p.inProject === "ACTIVE" || p.inProject === "INVITED";
          const on = p.id in picked;
          return (
            <li key={p.id} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
              <label className={`flex min-w-[220px] flex-1 items-center gap-3 ${blocked ? "opacity-60" : "cursor-pointer"}`}>
                <input type="checkbox" checked={on} disabled={blocked} onChange={() => toggle(p.id)} className="size-4" />
                <span className="min-w-0"><span className="block truncate text-[15px] text-ink">{p.name}</span><span className="block truncate text-[13px] text-muted">{[p.title, p.department].filter(Boolean).join(" · ") || "Employee"}{blocked ? ` · ${p.inProject === "ACTIVE" ? "already on the team" : "request sent"}` : ""}</span></span>
              </label>
              {on ? <input value={picked[p.id]} onChange={(e) => set({ ...picked, [p.id]: e.target.value })} maxLength={60} placeholder="Their part, e.g. Backend" aria-label={`What ${p.name} will do`} className={`${field} h-9 w-[210px] text-[14px]`} /> : null}
            </li>
          );
        })}
        {shown.length === 0 ? <li className="px-3 py-4 text-[14px] text-muted">Nobody matches.</li> : null}
      </ul>
      <p className="text-[13px] text-muted" aria-live="polite">{value.length === 0 ? "Nobody chosen yet. You can also invite people later." : `${value.length} chosen. Each gets a request and a message in their inbox.`}</p>
    </div>
  );
}
