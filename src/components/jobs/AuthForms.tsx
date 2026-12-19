"use client";
import Link from "next/link";
import { useActionState } from "react";
import { demoCandidateAction, forgotAction, setPasswordAction, signInAction, signUpAction, type FormState } from "@/app/(public)/jobs/actions";
import { inputCls, labelCls } from "@/components/hiring/fields";

const primary = "inline-flex h-11 w-full items-center justify-center bg-action px-5 text-[15px] font-medium text-on-action hover:bg-action-hover disabled:bg-chip disabled:text-muted";
const Msg = ({ s }: { s: FormState }) => (<>
  {s.error ? <p role="alert" className="text-[14px] text-danger">{s.error}</p> : null}
  {s.ok ? <p role="status" className="border border-line bg-tint p-3 text-[14px] text-ink">{s.ok}{s.demoLink ? <> <a href={s.demoLink} className="mt-2 block font-medium text-brand-strong underline underline-offset-4">Confirm my email and choose a password</a></> : null}</p> : null}
</>);

export function SignInForm({ next }: { next: string }) {
  const [s, action, pending] = useActionState<FormState, FormData>(signInAction, {});
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="next" value={next} />
      <div><label className={labelCls} htmlFor="si-email">Email</label><input id="si-email" name="email" type="email" required autoComplete="email" className={inputCls} /></div>
      <div><label className={labelCls} htmlFor="si-pass">Password</label><input id="si-pass" name="password" type="password" required autoComplete="current-password" className={inputCls} /></div>
      <Msg s={s} />
      <button type="submit" disabled={pending} className={primary}>{pending ? "Signing in…" : "Sign in"}</button>
      <p className="flex justify-between text-[14px]"><Link href="/jobs/forgot" className="text-brand-strong underline underline-offset-4">Forgot password?</Link><Link href={`/jobs/sign-up?next=${encodeURIComponent(next)}`} className="text-brand-strong underline underline-offset-4">Create an account</Link></p>
    </form>
  );
}

export function SignUpForm({ next }: { next: string }) {
  const [s, action, pending] = useActionState<FormState, FormData>(signUpAction, {});
  if (s.ok) return <Msg s={s} />;
  return (
    <form action={action} className="space-y-4">
      <div><label className={labelCls} htmlFor="su-name">Full name</label><input id="su-name" name="name" required minLength={2} maxLength={120} autoComplete="name" className={inputCls} /></div>
      <div><label className={labelCls} htmlFor="su-email">Email</label><input id="su-email" name="email" type="email" required maxLength={254} autoComplete="email" className={inputCls} /></div>
      <p className="text-[13px] text-muted">We email you a link to confirm your address. You choose your password after that.</p>
      <Msg s={s} />
      <button type="submit" disabled={pending} className={primary}>{pending ? "Sending…" : "Create account"}</button>
      <p className="text-[14px] text-muted">Already have one? <Link href={`/jobs/sign-in?next=${encodeURIComponent(next)}`} className="text-brand-strong underline underline-offset-4">Sign in</Link></p>
    </form>
  );
}

export function ForgotForm() {
  const [s, action, pending] = useActionState<FormState, FormData>(forgotAction, {});
  if (s.ok) return <Msg s={s} />;
  return (
    <form action={action} className="space-y-4">
      <div><label className={labelCls} htmlFor="fg-email">Email</label><input id="fg-email" name="email" type="email" required autoComplete="email" className={inputCls} /></div>
      <Msg s={s} />
      <button type="submit" disabled={pending} className={primary}>{pending ? "Sending…" : "Email me a link"}</button>
    </form>
  );
}

export function SetPasswordForm({ token, next, min }: { token: string; next: string; min: number }) {
  const [s, action, pending] = useActionState<FormState, FormData>(setPasswordAction, {});
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="token" value={token} /><input type="hidden" name="next" value={next} />
      <div><label className={labelCls} htmlFor="sp-pass">New password</label><input id="sp-pass" name="password" type="password" required minLength={min} autoComplete="new-password" className={inputCls} /><p className="mt-1 text-[13px] text-muted">At least {min} characters.</p></div>
      <div><label className={labelCls} htmlFor="sp-again">Type it again</label><input id="sp-again" name="again" type="password" required minLength={min} autoComplete="new-password" className={inputCls} /></div>
      <Msg s={s} />
      <button type="submit" disabled={pending} className={primary}>{pending ? "Saving…" : "Confirm email and continue"}</button>
    </form>
  );
}

/** Public demo only: skip the account and look around as a ready-made candidate. */
export function DemoCandidateButton() {
  return (
    <form action={demoCandidateAction} className="mt-4 border-t border-line pt-4">
      <p className="mb-2 text-[13px] text-muted">Just looking?</p>
      <button type="submit" className="inline-flex h-11 w-full items-center justify-center border border-line bg-surface px-5 text-[15px] text-ink hover:bg-tint">Try the demo candidate</button>
    </form>
  );
}
