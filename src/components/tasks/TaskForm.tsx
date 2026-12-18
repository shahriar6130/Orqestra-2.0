"use client";
import { useActionState, useState } from "react";
import { createTaskAction, type TaskFormState } from "@/app/(app)/tasks/actions";
import { TEXT_MAX, TITLE_MAX } from "@/lib/work-tasks";

const field = "w-full rounded-control border border-line bg-surface px-3 text-[15px] text-ink outline-none focus:border-brand";
const label = "mb-1.5 block text-[13px] font-medium text-ink";

export function TaskForm({ people, isAdmin, reportIds }: { people: { id: string; name: string; title: string | null }[]; isAdmin: boolean; reportIds: string[] }) {
  const [state, action, pending] = useActionState<TaskFormState, FormData>(createTaskAction, {});
  const [assignee, setAssignee] = useState("");
  const canForce = Boolean(assignee) && (isAdmin || reportIds.includes(assignee));
  return (
    <form action={action} className="flex max-w-[680px] flex-col gap-4">
      <div>
        <label htmlFor="t-who" className={label}>Assign to</label>
        <select id="t-who" name="assigneeId" required value={assignee} onChange={(e) => setAssignee(e.target.value)} className={`${field} h-11`}>
          <option value="" disabled>Choose a person</option>
          {people.map((p) => <option key={p.id} value={p.id}>{p.name}{p.title ? ` · ${p.title}` : ""}</option>)}
        </select>
      </div>
      <div><label htmlFor="t-title" className={label}>Title</label><input id="t-title" name="title" required minLength={3} maxLength={TITLE_MAX} className={`${field} h-11`} /></div>
      <div><label htmlFor="t-desc" className={label}>What needs to be done</label><textarea id="t-desc" name="description" required minLength={5} maxLength={TEXT_MAX} rows={6} className={`${field} py-2`} /></div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div><label htmlFor="t-due" className={label}>Deadline (optional)</label><input id="t-due" name="dueOn" type="date" className={`${field} h-11`} /></div>
        <div><label htmlFor="t-pri" className={label}>Priority</label><select id="t-pri" name="priority" defaultValue="normal" className={`${field} h-11`}><option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option></select></div>
      </div>
      {canForce ? (
        <label className="flex items-start gap-2 text-[15px] text-ink"><input type="checkbox" name="force" className="mt-1" /><span><strong>Assign directly.</strong> They do not need to accept it, and cannot decline it. You can do this because you manage them{isAdmin ? " (or are an admin)" : ""}.</span></label>
      ) : assignee ? <p className="text-[14px] text-muted">They will be asked to accept or decline it, with a reason.</p> : null}
      {state.error ? <p role="alert" className="text-[13px] text-danger">{state.error}</p> : null}
      <button type="submit" disabled={pending} className="inline-flex h-11 w-fit items-center rounded-control bg-action px-5 text-[15px] font-medium text-on-action hover:bg-action-hover disabled:bg-chip disabled:text-muted">{pending ? "Assigning…" : "Assign task"}</button>
    </form>
  );
}
