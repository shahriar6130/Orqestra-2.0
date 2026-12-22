"use client";
import { Check, Play, RotateCcw, Send, X } from "lucide-react";
import { useState, useTransition } from "react";
import { taskActionAction } from "@/app/(app)/tasks/actions";
import type { TaskAction } from "@/lib/work-tasks";
import type { TaskActions } from "@/server/work-tasks";

const btn = "inline-flex h-10 items-center gap-2 rounded-control px-4 text-[15px] disabled:opacity-60";
const primary = `${btn} bg-action text-on-action hover:bg-action-hover`;
const secondary = `${btn} border border-line text-ink hover:bg-tint`;
const danger = `${btn} bg-danger text-white hover:bg-[#98201f]`;

type Needs = { action: TaskAction; label: string; hint: string; button: string };
const NOTE: Partial<Record<TaskAction, Needs>> = {
  decline: { action: "decline", label: "Why are you declining?", hint: "The sender sees this and can reassign the task.", button: "Decline task" },
  submit: { action: "submit", label: "What did you do?", hint: "Describe the work or link to where it is. The sender reviews it.", button: "Submit for review" },
  changes: { action: "changes", label: "What needs to change?", hint: "The task goes back to the person with your note.", button: "Send back" },
  approve: { action: "approve", label: "Note (optional)", hint: "Anything you want to add when approving.", button: "Approve and finish" },
  cancel: { action: "cancel", label: "", hint: "", button: "Cancel task" },
};

export function TaskActionsPanel({ id, actions }: { id: string; actions: TaskActions }) {
  const [pending, start] = useTransition();
  const [open, setOpen] = useState<TaskAction | null>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const run = (action: TaskAction) => start(async () => { const r = await taskActionAction(id, action, note); if (r.error) setError(r.error); else { setOpen(null); setNote(""); setError(null); } });
  const needs = open ? NOTE[open] : null;
  if (!Object.values(actions).some(Boolean)) return null;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        {actions.accept ? <button type="button" disabled={pending} onClick={() => run("accept")} className={primary}><Check size={16} aria-hidden />Accept task</button> : null}
        {actions.decline ? <button type="button" onClick={() => { setOpen(open === "decline" ? null : "decline"); setError(null); }} className={danger}><X size={16} aria-hidden />Decline</button> : null}
        {actions.start ? <button type="button" disabled={pending} onClick={() => run("start")} className={primary}><Play size={16} aria-hidden />Start working</button> : null}
        {actions.submit ? <button type="button" onClick={() => { setOpen(open === "submit" ? null : "submit"); setError(null); }} className={primary}><Send size={16} aria-hidden />Submit work</button> : null}
        {actions.approve ? <button type="button" onClick={() => { setOpen(open === "approve" ? null : "approve"); setError(null); }} className={primary}><Check size={16} aria-hidden />Approve</button> : null}
        {actions.changes ? <button type="button" onClick={() => { setOpen(open === "changes" ? null : "changes"); setError(null); }} className={secondary}><RotateCcw size={16} aria-hidden />Ask for changes</button> : null}
        {actions.cancel ? <button type="button" onClick={() => { setOpen(open === "cancel" ? null : "cancel"); setError(null); }} className={danger}>Cancel task</button> : null}
      </div>
      {open && needs ? (
        <div className="flex max-w-[560px] flex-col gap-2 rounded-card border border-line p-3">
          {needs.label ? <><label htmlFor="task-note" className="text-[13px] font-medium text-ink">{needs.label}</label><textarea id="task-note" value={note} onChange={(e) => setNote(e.target.value)} rows={3} maxLength={4000} className="rounded-control border border-line bg-surface px-3 py-2 text-[15px]" /><p className="text-[13px] text-muted">{needs.hint}</p></> : <p className="text-[14px] text-ink">The task stops here. The person is not asked to do it.</p>}
          <button type="button" disabled={pending} onClick={() => run(open)} className={`${open === "cancel" || open === "decline" ? danger : primary} w-fit`}>{pending ? "Saving…" : needs.button}</button>
        </div>
      ) : null}
      {error ? <p role="alert" className="text-[13px] text-danger">{error}</p> : null}
    </div>
  );
}
