"use client";
import { useState, useTransition } from "react";
import type { SalaryState } from "@/app/(app)/salary/actions";

const base = "inline-flex h-10 items-center gap-2 rounded-control px-4 text-[15px] disabled:opacity-60";
const TONE = { primary: "bg-action text-on-action hover:bg-action-hover", plain: "border border-line text-ink hover:bg-tint", danger: "bg-danger text-white hover:bg-[#98201f]" } as const;
type Tone = keyof typeof TONE;

/** One press runs a server action. A refusal shows under the button in words. */
export function DoButton({ action, label, tone = "plain", confirm, small }: { action: () => Promise<SalaryState>; label: string; tone?: Tone; confirm?: string; small?: boolean }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="inline-flex flex-col gap-1">
      <button type="button" disabled={pending} onClick={() => { if (confirm && !window.confirm(confirm)) return; start(async () => { const r = await action(); setError(r.error ?? null); }); }} className={`${base} ${small ? "!h-9 !px-3 text-[14px]" : ""} ${TONE[tone]}`}>{pending ? "Working…" : label}</button>
      {error ? <span role="alert" className="max-w-[320px] text-[13px] text-danger">{error}</span> : null}
    </span>
  );
}

/** A button that first asks for a line of text (a reason, a payment reference), then runs the action with it. */
export function NoteButton({ action, label, noteLabel, required = false, tone = "plain", submitLabel, small }: { action: (note: string) => Promise<SalaryState>; label: string; noteLabel: string; required?: boolean; tone?: Tone; submitLabel?: string; small?: boolean }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const id = `n-${label.replace(/\W+/g, "-")}-${noteLabel.length}`;
  if (!open) return <button type="button" onClick={() => setOpen(true)} className={`${base} ${small ? "!h-9 !px-3 text-[14px]" : ""} ${TONE[tone]}`}>{label}</button>;
  return (
    <span className="flex w-full max-w-[420px] flex-col gap-2 rounded-card border border-line p-3">
      <label htmlFor={id} className="text-[13px] font-medium text-ink">{noteLabel}{required ? "" : " (optional)"}</label>
      <textarea id={id} value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={500} className="rounded-control border border-line bg-surface px-3 py-2 text-[15px] text-ink outline-none focus:border-brand" />
      <span className="flex gap-2">
        <button type="button" disabled={pending || (required && note.trim().length < 3)} onClick={() => start(async () => { const r = await action(note); if (r.error) setError(r.error); else { setError(null); setOpen(false); setNote(""); } })} className={`${base} ${TONE[tone]}`}>{pending ? "Saving…" : submitLabel ?? label}</button>
        <button type="button" onClick={() => { setOpen(false); setError(null); }} className={`${base} ${TONE.plain}`}>Cancel</button>
      </span>
      {error ? <span role="alert" className="text-[13px] text-danger">{error}</span> : null}
    </span>
  );
}
