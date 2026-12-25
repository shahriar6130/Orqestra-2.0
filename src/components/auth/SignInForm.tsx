"use client";
import { Eye, EyeOff, LockKeyhole } from "lucide-react";
import Link from "next/link";
import { useActionState, useState, useSyncExternalStore } from "react";
import type { RoleName } from "@/lib/roles";
import { signIn, type SignInState } from "@/app/session-actions";

const field =
  "h-12 w-full rounded-control border border-line bg-surface px-4 text-[16px] text-ink outline-none transition-colors duration-fast ease-standard placeholder:text-muted/70 hover:border-muted/40 focus:border-brand aria-[invalid=true]:border-danger";

const ENTRANCE: Record<RoleName, string> = { SUPER_ADMIN: "super-admin", ADMIN: "admin", EMPLOYEE: "employee" };
const subscribeHydration = () => () => {};
const clientReady = () => true;
const serverNotReady = () => false;

export function SignInForm({ role }: { role?: RoleName }) {
  const [state, action, pending] = useActionState<SignInState, FormData>(signIn.bind(null, role ?? null), {});
  const hydrated = useSyncExternalStore(subscribeHydration, clientReady, serverNotReady);
  const [show, setShow] = useState(false);
  return (
    <form action={action} className="flex flex-col gap-4">
      {!hydrated ? <p role="status" className="text-sm text-muted">Loading sign-in. Enable JavaScript if this does not finish.</p> : null}
      <div>
        <label htmlFor="email" className="mb-1.5 block text-[13px] font-medium text-ink">
          Email
        </label>
        <input id="email" name="email" type="email" autoComplete="username" defaultValue={state.email} key={state.email} required autoFocus aria-invalid={Boolean(state.error)} className={field} />
      </div>
      <div>
        <label htmlFor="password" className="mb-1.5 block text-[13px] font-medium text-ink">
          Password
        </label>
        <div className="relative">
          <input id="password" name="password" type={show ? "text" : "password"} autoComplete="current-password" required aria-invalid={Boolean(state.error)} className={`${field} pr-11`} />
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            aria-label={show ? "Hide password" : "Show password"}
            className="absolute right-1 top-1 inline-flex size-10 items-center justify-center rounded-control text-muted transition-colors duration-fast hover:text-ink"
          >
            {show ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
          </button>
        </div>
      </div>
      {state.error ? (
        <p role="alert" className="text-[13px] text-danger">
          {state.error}
        </p>
      ) : null}
      {state.error === "That email and password do not match." ? (
        // Issue #29: the usual reasons, without saying whether the account exists.
        <p className="-mt-2 text-[13px] text-muted">New accounts must be activated first with the link from your administrator.</p>
      ) : null}
      <Link href={`/forgot-password${role ? `?from=${ENTRANCE[role]}` : ""}`} className="self-end text-[14px] font-medium text-brand-strong underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
        Forgot password?
      </Link>
      <button
        type="submit"
        disabled={!hydrated || pending}
        className="mt-1 inline-flex h-12 items-center justify-center gap-2 rounded-control bg-action text-[15px] font-medium text-on-action transition-all duration-fast ease-standard hover:bg-action-hover active:scale-[0.98] disabled:cursor-wait"
      >
        {pending ? <span className="spinner" aria-hidden /> : <LockKeyhole size={16} aria-hidden />}
        {pending ? "Signing in" : "Sign in"}
      </button>
    </form>
  );
}
