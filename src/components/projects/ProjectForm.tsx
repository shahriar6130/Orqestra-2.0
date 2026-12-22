"use client";
import { useActionState } from "react";
import { createProjectAction, type ProjectFormState } from "@/app/(app)/projects/actions";
import { InviteePicker, type Person } from "@/components/projects/InviteePicker";
import { GOAL_MAX, NAME_MAX, TEXT_MAX } from "@/lib/projects";

const field = "w-full rounded-control border border-line bg-surface px-3 text-[15px] text-ink outline-none focus:border-brand";
const label = "mb-1.5 block text-[13px] font-medium text-ink";

export function ProjectForm({ people }: { people: Person[] }) {
  const [state, action, pending] = useActionState<ProjectFormState, FormData>(createProjectAction, {});
  return (
    <form action={action} className="flex max-w-[760px] flex-col gap-5">
      <div><label htmlFor="p-name" className={label}>Project name</label><input id="p-name" name="name" required minLength={3} maxLength={NAME_MAX} className={`${field} h-11`} /></div>
      <div><label htmlFor="p-desc" className={label}>What is it about?</label><textarea id="p-desc" name="description" required minLength={10} maxLength={TEXT_MAX} rows={5} className={`${field} py-2`} placeholder="What the team will build or run, and why it matters." /></div>
      <div><label htmlFor="p-goal" className={label}>Goal (optional)</label><textarea id="p-goal" name="goal" maxLength={GOAL_MAX} rows={2} className={`${field} py-2`} placeholder="How we will know it worked." /></div>
      <div className="grid gap-4 sm:grid-cols-3">
        <div><label htmlFor="p-start" className={label}>Start (optional)</label><input id="p-start" name="startOn" type="date" className={`${field} h-11`} /></div>
        <div><label htmlFor="p-due" className={label}>Due (optional)</label><input id="p-due" name="dueOn" type="date" className={`${field} h-11`} /></div>
        <div><label htmlFor="p-pri" className={label}>Priority</label><select id="p-pri" name="priority" defaultValue="normal" className={`${field} h-11`}><option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option></select></div>
      </div>
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 text-[15px] font-semibold text-ink">Invite your team</legend>
        <p className="text-[14px] text-muted">Each person gets a request. They join the project only when they accept, and they can decline with a reason.</p>
        <InviteePicker people={people} />
        <div><label htmlFor="p-msg" className={label}>Note to the team (optional)</label><textarea id="p-msg" name="message" maxLength={1000} rows={2} className={`${field} py-2`} placeholder="Why you are asking them." /></div>
      </fieldset>
      {state.error ? <p role="alert" className="text-[14px] text-danger">{state.error}</p> : null}
      <button type="submit" disabled={pending} className="inline-flex h-11 w-fit items-center rounded-control bg-action px-5 text-[15px] font-medium text-on-action hover:bg-action-hover disabled:bg-chip disabled:text-muted">{pending ? "Creating…" : "Create project and send requests"}</button>
    </form>
  );
}
