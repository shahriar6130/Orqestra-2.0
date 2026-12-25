"use client";
import { UserPlus } from "lucide-react";
import Link from "next/link";
import { useActionState, useMemo, useState, useSyncExternalStore } from "react";
import { suggestCompanyEmail } from "@/lib/company-email";
import { createEmployeeAction, type FormState } from "@/app/(app)/employees/actions";
import { LinkBox } from "./LinkBox";

const field = "h-11 w-full rounded-control border border-line bg-surface px-3 text-[15px] text-ink outline-none transition-colors duration-fast focus:border-brand";
type Opt = { id: string; label: string };
type Prefill = { name: string; email: string; title: string };
// Controlled fields must not accept input before React has attached their handlers.
const subscribeHydration = () => () => {};
const clientReady = () => true;
const serverNotReady = () => false;

export function EmployeeForm({ departments, managers, roles, applications, domain = null, takenEmails = [], initialPrefill }: {
  departments: Opt[]; managers: Opt[]; roles: readonly string[]; applications: (Opt & { email: string })[];
  domain?: string | null; takenEmails?: string[];
  initialPrefill?: Prefill;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(createEmployeeAction, {});
  const hydrated = useSyncExternalStore(subscribeHydration, clientReady, serverNotReady);
  const [role, setRole] = useState("EMPLOYEE");
  const [applicationId, setApplicationId] = useState("");
  const [mailboxConfirmed, setMailboxConfirmed] = useState(false);
  const [contactConfirmed, setContactConfirmed] = useState(false);
  const selected = role === "EMPLOYEE" ? applications.find((application) => application.id === applicationId) : undefined;
  // Issue #27: suggest first.last@company-domain until the address is typed by hand.
  const [name, setName] = useState(initialPrefill?.name ?? "");
  const [email, setEmail] = useState("");
  const [emailEdited, setEmailEdited] = useState(false);
  const taken = useMemo(() => new Set(takenEmails), [takenEmails]);
  const shownEmail = emailEdited ? email : suggestCompanyEmail(name, domain, taken);
  // Kept from the submit, because the suggestion moves on once the new address exists.
  const [submittedEmail, setSubmittedEmail] = useState("");
  if (state.ok && state.employeeId) {
    // Issue #28: show the sign-in address with the link, plus a ready-to-send message.
    const entrance = typeof window === "undefined" ? "" : `${window.location.origin}${role === "ADMIN" ? "/admin" : "/employee"}`;
    const message = state.link
      ? `Hi ${name.trim()},\n\nYour Orqestra account is ready.\nSign-in address: ${submittedEmail}\nChoose your password with this one-time link (it works for 72 hours):\n${state.link}\n\nAfterwards, sign in at ${entrance} with that address and your new password.`
      : "";
    return (
      <div className="flex max-w-[640px] flex-col gap-4">
        <p role="status" className="text-ink">{state.emailed ? "Activation email sent to the verified onboarding contact." : "The account is pending activation."}</p>
        <p className="text-sm text-ink">Company sign-in address: <strong className="font-mono">{submittedEmail}</strong></p>
        {state.error ? <p role="alert" className="text-[13px] text-danger">{state.error}</p> : null}
        {state.link ? <>
          <p className="text-sm text-ink">Share the company address and this link only with the verified onboarding contact.</p>
          <LinkBox link={state.link} />
          <label htmlFor="onboarding-message" className="text-[13px] font-medium text-ink">Message to send (address, link and where to sign in)</label>
          <textarea id="onboarding-message" readOnly rows={8} value={message} onFocus={(e) => e.currentTarget.select()}
            className="w-full rounded-control border border-line bg-surface p-3 font-mono text-[13px] text-ink" />
        </> : null}
        <Link href={`/employees/${state.employeeId}`} className="text-brand-strong underline underline-offset-4">Open employee record</Link>
      </div>
    );
  }
  const label = "mb-1.5 block text-[13px] font-medium text-ink";
  return (
    <form action={action} onSubmit={() => setSubmittedEmail(shownEmail.trim().toLowerCase())} className="max-w-[640px]">
      <fieldset disabled={!hydrated} aria-busy={!hydrated} className="grid min-w-0 grid-cols-1 gap-4 border-0 p-0 sm:grid-cols-2">
      <div>
        <label className={label} htmlFor="role">Role</label>
        <select id="role" name="role" className={field} value={role} onChange={(e) => { setRole(e.target.value); setApplicationId(""); setContactConfirmed(false); }}>
          {roles.map((r) => <option key={r} value={r}>{r === "ADMIN" ? "HR Admin" : "Employee"}</option>)}
        </select>
      </div>
      {role === "EMPLOYEE" && applications.length > 0 ? (
        <div>
          <label className={label} htmlFor="onboardingApplicationId">Hired application (optional)</label>
          <select id="onboardingApplicationId" name="onboardingApplicationId" className={field} value={applicationId} onChange={(e) => { setApplicationId(e.target.value); setContactConfirmed(false); }}>
            <option value="">No linked application</option>
            {applications.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
          </select>
        </div>
      ) : null}
      <div className="sm:col-span-2"><label className={label} htmlFor="name">Full name</label><input id="name" name="name" required className={field} value={name} onChange={(e) => { setName(e.target.value); if (!emailEdited) setMailboxConfirmed(false); }} /></div>
      <div>
        <label className={label} htmlFor="email">Company email (sign-in)</label>
        <input id="email" name="email" type="email" autoComplete="off" required className={field} value={shownEmail}
          aria-describedby={domain ? "email-hint" : undefined}
          onChange={(e) => { setEmail(e.target.value); setEmailEdited(true); setMailboxConfirmed(false); }} />
        {domain ? <p id="email-hint" className="mt-1 text-[12px] text-muted">{emailEdited ? `Company domain: ${domain}` : `Suggested from your company domain (${domain}). You can change it.`}</p> : null}
      </div>
      <div>
        <label className={label} htmlFor="onboardingEmail">Onboarding contact email</label>
        <input key={selected?.id ?? "unlinked"} id="onboardingEmail" name="onboardingEmail" type="email" autoComplete="off" required defaultValue={selected?.email ?? initialPrefill?.email} readOnly={Boolean(selected)} className={field} onChange={() => setContactConfirmed(false)} />
      </div>
      <label className="flex items-start gap-2 text-sm text-ink sm:col-span-2">
        <input type="checkbox" name="mailboxConfirmed" required checked={mailboxConfirmed} onChange={(e) => setMailboxConfirmed(e.target.checked)} className="mt-1" />
        I confirm the company mailbox already exists.
      </label>
      <label className="flex items-start gap-2 text-sm text-ink sm:col-span-2">
        <input type="checkbox" name="onboardingContactConfirmed" required checked={contactConfirmed} onChange={(e) => setContactConfirmed(e.target.checked)} className="mt-1" />
        I verified that the recipient can access the onboarding contact email.
      </label>
      <div><label className={label} htmlFor="title">Job title</label><input id="title" name="title" required className={field} defaultValue={initialPrefill?.title} /></div>
      <div><label className={label} htmlFor="startDate">Start date</label><input id="startDate" name="startDate" type="date" required className={field} /></div>
      <div>
        <label className={label} htmlFor="departmentId">Department</label>
        <select id="departmentId" name="departmentId" className={field} defaultValue=""><option value="">None</option>{departments.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}</select>
      </div>
      <div>
        <label className={label} htmlFor="managerId">Manager</label>
        <select id="managerId" name="managerId" className={field} defaultValue=""><option value="">None</option>{managers.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</select>
      </div>

      {state.error ? <p role="alert" className="text-[13px] text-danger sm:col-span-2">{state.error}</p> : null}
      <div className="sm:col-span-2">
        <button type="submit" disabled={pending} className="inline-flex h-11 items-center gap-2 rounded-control bg-action px-5 text-[15px] font-medium text-on-action hover:bg-action-hover disabled:bg-chip disabled:text-muted">
          <UserPlus size={16} aria-hidden />{pending ? "Issuing account" : "Issue account and send activation"}
        </button>
      </div>
      </fieldset>
    </form>
  );
}
