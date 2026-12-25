"use client";
import { Plus } from "lucide-react";
import { useActionState, useRef, useState } from "react";
import { createProjectTaskAction, type ProjectFormState } from "@/app/(app)/projects/actions";
import { TEXT_MAX, TITLE_MAX } from "@/lib/work-tasks";

const field = "w-full rounded-control border border-line bg-surface px-3 text-[15px] text-ink outline-none focus:border-brand";
const label = "mb-1.5 block text-[13px] font-medium text-ink";

export function ProjectTaskForm({ projectId, team, viewerId, canAssign }: { projectId: string; team: { id: string; name: string }[]; viewerId: string; canAssign: boolean }) {
  const bound = createProjectTaskAction.bind(null, projectId);
  const [state, action, pending] = useActionState<ProjectFormState, FormData>(async (prev, form) => { const r = await bound(prev, form); if (r.ok) ref.current?.reset(); return r; }, {});
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLFormElement>(null);
  return (
    <div className="flex flex-col gap-3">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="inline-flex h-10 w-fit items-center gap-2 rounded-control bg-action px-4 text-[15px] font-medium text-on-action hover:bg-action-hover"><Plus size={16} aria-hidden />Add a task</button>
      {open ? (
        <form ref={ref} action={action} className="flex max-w-[720px] flex-col gap-4 rounded-card border border-line p-4">
          <div><label htmlFor="pt-title" className={label}>Title</label><input id="pt-title" name="title" required minLength={3} maxLength={TITLE_MAX} className={`${field} h-11`} /></div>
          <div><label htmlFor="pt-desc" className={label}>What needs to be done</label><textarea id="pt-desc" name="description" required minLength={5} maxLength={TEXT_MAX} rows={4} className={`${field} py-2`} /></div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div><label htmlFor="pt-who" className={label}>Give it to</label><select id="pt-who" name="assigneeId" defaultValue={viewerId} disabled={!canAssign && team.length <= 1} className={`${field} h-11`}>{team.filter((m) => canAssign || m.id === viewerId).map((m) => <option key={m.id} value={m.id}>{m.id === viewerId ? `${m.name} (me)` : m.name}</option>)}</select></div>
            <div><label htmlFor="pt-rev" className={label}>Who approves it</label><select id="pt-rev" name="reviewerId" defaultValue="" className={`${field} h-11`}><option value="">Me, or the project owner for my own tasks</option>{team.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></div>
            <div><label htmlFor="pt-due" className={label}>Deadline (optional)</label><input id="pt-due" name="dueOn" type="date" className={`${field} h-11`} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><label htmlFor="pt-pri" className={label}>Priority</label><select id="pt-pri" name="priority" defaultValue="normal" className={`${field} h-11`}><option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option></select></div>
              <div><label htmlFor="pt-est" className={label}>Hours (optional)</label><input id="pt-est" name="estimateHours" type="number" min={0.5} max={1000} step={0.5} className={`${field} h-11`} /></div>
            </div>
          </div>
          {state.error ? <p role="alert" className="text-[13px] text-danger">{state.error}</p> : null}
          {state.ok ? <p role="status" className="text-[13px] text-success">{state.ok}</p> : null}
          <button type="submit" disabled={pending} className="inline-flex h-10 w-fit items-center rounded-control bg-action px-4 text-[15px] font-medium text-on-action hover:bg-action-hover disabled:bg-chip disabled:text-muted">{pending ? "Adding…" : "Add task"}</button>
        </form>
      ) : null}
    </div>
  );
}
