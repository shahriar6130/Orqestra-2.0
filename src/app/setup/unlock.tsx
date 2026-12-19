"use client";
import { KeyRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useActionState } from "react";
import { unlockSetupAction } from "./unlock-action";

export function SetupUnlock() {
  const router = useRouter();
  const [state, action, pending] = useActionState(async (_p: { error?: string }, form: FormData) => {
    const r = await unlockSetupAction(form);
    if (!r.error) router.refresh();
    return r;
  }, {});
  return (
    <main className="grid min-h-dvh place-items-center bg-bg px-6">
      <form action={action} className="w-full max-w-sm border border-line bg-surface/90 p-8">
        <KeyRound size={30} strokeWidth={1.4} aria-hidden className="text-brand-strong" />
        <h1 className="mt-3 font-display text-[28px] text-ink">Set up this workspace</h1>
        <p className="mt-2 text-[14px] text-muted">Enter the setup key from the server&rsquo;s configuration. Only the person who runs this server has it.</p>
        <label htmlFor="setup-key" className="mt-5 block text-[13px] font-medium text-ink">Setup key</label>
        <input id="setup-key" name="key" type="password" required autoComplete="off" className="mt-1.5 h-11 w-full border border-line bg-surface px-3 text-[15px] text-ink outline-none focus:border-brand" />
        {state.error ? <p role="alert" className="mt-3 text-[13px] text-danger">{state.error}</p> : null}
        <button type="submit" disabled={pending} className="mt-5 inline-flex h-11 w-full items-center justify-center bg-action text-[15px] font-medium text-on-action hover:bg-action-hover disabled:bg-chip disabled:text-muted">{pending ? "Checking…" : "Continue"}</button>
      </form>
    </main>
  );
}
