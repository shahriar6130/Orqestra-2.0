"use client";
// Issue #38: technical criteria and other criteria are separate lists, there is no forced count,
// and nothing here is replaced by AI: suggestions are only ever added to what the person wrote.
import { AlertTriangle, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { IconButton } from "@/components/ui/IconButton";
import { MAX_CRITERIA, protectedWarning, type Criterion, type CriterionKind } from "@/server/hiring/criteria";
import { inputCls } from "./fields";

export type EditableCriterion = Pick<Criterion, "label" | "must"> & { id?: string; kind?: CriterionKind };

const SECTIONS: { kind: CriterionKind; title: string; hint: string; placeholder: string }[] = [
  { kind: "technical", title: "Technical criteria", hint: "Tools, technologies and specialist skills.", placeholder: "For example: Writes SQL queries for reporting" },
  { kind: "other", title: "Other criteria", hint: "Experience, communication, ownership and everything else.", placeholder: "For example: Handles escalated customer issues" },
];

export function CriteriaEditor({ value, onChange }: { value: EditableCriterion[]; onChange: (next: EditableCriterion[]) => void }) {
  const set = (i: number, patch: Partial<EditableCriterion>) => onChange(value.map((c, j) => (j === i ? { ...c, ...patch } : c)));
  const kindOf = (c: EditableCriterion): CriterionKind => c.kind ?? "other";

  return (
    <div className="space-y-6">
      <div className="flex items-baseline justify-between">
        <span className="text-[14px] font-medium text-ink">Criteria</span>
        <span className="text-[13px] text-muted">{value.filter((c) => c.label.trim()).length} written · up to {MAX_CRITERIA}</span>
      </div>
      {SECTIONS.map((section) => {
        const rows = value.map((c, i) => ({ c, i })).filter(({ c }) => kindOf(c) === section.kind);
        return (
          <section key={section.kind} aria-label={section.title}>
            <h3 className="text-[14px] font-semibold text-ink">{section.title}</h3>
            <p className="mb-2 text-[13px] text-muted">{section.hint}</p>
            <ul className="space-y-3">
              {rows.map(({ c, i }, n) => {
                const warning = protectedWarning(c.label);
                return (
                  <li key={i}>
                    <div className="flex items-center gap-2">
                      <input
                        aria-label={`${section.title}: criterion ${n + 1}`}
                        aria-invalid={warning ? true : undefined}
                        className={`${inputCls} ${warning ? "border-warning" : ""}`}
                        value={c.label}
                        maxLength={160}
                        placeholder={section.placeholder}
                        onChange={(e) => set(i, { label: e.target.value })}
                      />
                      <label className="flex shrink-0 items-center gap-2 text-[14px] text-ink">
                        <input type="checkbox" checked={c.must} onChange={(e) => set(i, { must: e.target.checked })} />
                        Must have
                      </label>
                      <IconButton label={`Remove ${section.title.toLowerCase()} ${n + 1}`} icon={<Trash2 size={16} aria-hidden />} onClick={() => onChange(value.filter((_, j) => j !== i))} />
                    </div>
                    {warning ? (
                      <p role="alert" className="mt-1 flex items-start gap-1.5 text-[13px] text-warning">
                        <AlertTriangle size={14} className="mt-0.5 shrink-0" aria-hidden />
                        {warning}
                      </p>
                    ) : null}
                  </li>
                );
              })}
            </ul>
            <Button
              variant="secondary"
              className="mt-3"
              leading={<Plus size={16} aria-hidden />}
              disabled={value.length >= MAX_CRITERIA}
              onClick={() => onChange([...value, { label: "", must: false, kind: section.kind }])}
            >
              Add {section.kind === "technical" ? "technical" : "other"} criterion
            </Button>
          </section>
        );
      })}
    </div>
  );
}
