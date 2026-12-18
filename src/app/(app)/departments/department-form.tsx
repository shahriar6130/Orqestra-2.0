"use client";

import { Plus } from "lucide-react";
import { useActionState, useId } from "react";
import { createDepartmentAction, renameDepartmentAction } from "./actions";

const submit = "inline-flex h-11 items-center gap-2 rounded-control bg-action px-4 text-[15px] font-medium text-on-action hover:bg-action-hover disabled:bg-chip disabled:text-muted";

export function DepartmentForm({ department }: { department?: { id: string; name: string } }) {
  const [state, action, pending] = useActionState(department ? renameDepartmentAction : createDepartmentAction, {});
  const nameId = useId();
  const errorId = `${nameId}-error`;

  return (
    <form action={action} className="flex flex-col gap-2">
      {department ? <input type="hidden" name="id" value={department.id} /> : null}
      <label htmlFor={nameId} className="text-[13px] font-medium text-ink">Department name</label>
      <div className="flex flex-wrap items-center gap-3">
        <input
          id={nameId}
          name="name"
          required
          maxLength={120}
          defaultValue={state.name ?? department?.name ?? ""}
          aria-invalid={state.error ? true : undefined}
          aria-describedby={state.error ? errorId : undefined}
          className="h-11 w-full max-w-[360px] rounded-control border border-line bg-surface px-3 text-[15px] text-ink outline-none focus:border-brand"
        />
        {department ? <button type="submit" disabled={pending} className={submit}>{pending ? "Saving…" : "Save name"}</button> : null}
      </div>
      {!department ? (
        <>
          <p className="max-w-[560px] text-[13px] text-muted">
            Confirm with your password.
          </p>
          <label htmlFor={`${nameId}-password`} className="text-[13px] font-medium text-ink">Your password</label>
          <div className="flex flex-wrap items-center gap-3">
            <input
              id={`${nameId}-password`}
              name="password"
              type="password"
              autoComplete="current-password"
              className="h-11 w-full max-w-[360px] rounded-control border border-line bg-surface px-3 text-[15px] text-ink outline-none focus:border-brand"
            />
            <button type="submit" disabled={pending} className={submit}><Plus size={16} aria-hidden />{pending ? "Saving…" : "Add department"}</button>
          </div>
        </>
      ) : null}
      {state.error ? <p id={errorId} role="alert" className="text-[13px] text-danger">{state.error}</p> : null}
      {state.success ? <p role="status" className="text-[13px] text-success">{state.success}</p> : null}
    </form>
  );
}
