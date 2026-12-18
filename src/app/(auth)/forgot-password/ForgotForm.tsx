"use client";
import { useActionState } from "react";
import { requestPasswordReset, type ForgotState } from "./actions";

const field = "h-12 w-full rounded-control border border-line bg-surface px-4 text-[16px] text-ink outline-none focus:border-brand aria-[invalid=true]:border-danger";

export function ForgotForm({ ownerEntrance }: { ownerEntrance: boolean }) {
  const [state, action, pending] = useActionState<ForgotState, FormData>(requestPasswordReset, {});
  if (state.outbox) return (
    <div role="status" className="space-y-3 text-[15px] text-ink">
      <p>This installation has no mail server, so nothing was emailed. If an active account uses that email, its reset link was saved to the local outbox on the computer that runs Orqestra.</p>
      <p>Open it with <code className="font-mono text-[13px]">npm run mail:outbox</code> on that computer, or ask your Super Admin to find it under <strong>Settings → Company email</strong>.</p>
      {ownerEntrance ? <p>Super Admin with no other admin: <code className="font-mono text-[13px]">npm run reset-password -- you@company.com</code> prints a link directly.</p> : null}
    </div>
  );
  if (state.sent) return <p role="status" className="text-[15px] text-ink">If an active account uses that email, a reset link is on its way. Check your company inbox.</p>;
  return (
    <form action={action} className="flex flex-col gap-4">
      <div>
        <label htmlFor="email" className="mb-1.5 block text-[13px] font-medium text-ink">Email</label>
        <input id="email" name="email" type="email" autoComplete="username" required autoFocus aria-invalid={Boolean(state.error)} className={field} />
      </div>
      {state.error ? <p role="alert" className="text-[13px] text-danger">{state.error}</p> : null}
      <button type="submit" disabled={pending} className="inline-flex h-12 items-center justify-center rounded-control bg-action text-[15px] font-medium text-on-action hover:bg-action-hover disabled:bg-chip disabled:text-muted">
        {pending ? "Sending…" : "Send reset link"}
      </button>
    </form>
  );
}
