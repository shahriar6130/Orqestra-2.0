"use client";
import { useActionState } from "react";
import { Button } from "@/components/ui/Button";
import { reconnectOfficeDatabase, type ReconnectState } from "./actions";

export function ReconnectForm() {
  const [state, action, pending] = useActionState<ReconnectState, FormData>(reconnectOfficeDatabase, {});
  return (
    <form action={action} className="mt-3 flex flex-col gap-3">
      <label htmlFor="databaseUrl" className="text-[14px] font-semibold text-ink">Database URL (local or online)</label>
      <input
        id="databaseUrl" name="databaseUrl" type="text" required autoComplete="off" spellCheck={false}
        placeholder="postgresql://user:password@host/database?sslmode=require"
        aria-invalid={state.error ? true : undefined} aria-describedby={state.error ? "databaseUrl-error" : undefined}
        className="h-12 rounded-control border border-line bg-surface px-4 font-mono text-[14px] text-ink"
      />
      {state.error ? <p id="databaseUrl-error" role="alert" className="text-[13px] text-danger">{state.error}</p> : null}
      <Button type="submit" disabled={pending}>{pending ? "Connecting…" : "Connect"}</Button>
    </form>
  );
}
