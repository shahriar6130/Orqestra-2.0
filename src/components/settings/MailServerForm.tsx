"use client";
// Issues #54 and #32: choose the local outbox or an SMTP server, test it, and read the outbox.
import { useActionState, useState, useTransition } from "react";
import { saveMailAction, sendTestMailAction, testMailAction, type MailFormState } from "@/app/(app)/settings/mail-actions";

const field = "h-11 w-full rounded-control border border-line bg-surface px-3 text-[15px] text-ink outline-none focus:border-brand";
const label = "mb-1.5 block text-[13px] font-medium text-ink";
const secondary = "inline-flex h-10 items-center rounded-control border border-line px-4 text-[15px] text-ink hover:bg-tint disabled:opacity-60";

export type MailFormProps = {
  settings: { mode: "outbox" | "smtp"; from: string; smtp: { host: string; port: number; secure: boolean; user: string; hasPassword: boolean } | null };
  envOverride: boolean;
  outbox: { id: string; to: string; subject: string; text: string; at: string }[];
};

export function MailServerForm({ settings, envOverride, outbox }: MailFormProps) {
  const [state, action, pending] = useActionState<MailFormState, FormData>(saveMailAction, {});
  const [mode, setMode] = useState(settings.mode);
  const [result, setResult] = useState<MailFormState>({});
  const [testing, startTest] = useTransition();
  const run = (fn: () => Promise<MailFormState>) => startTest(async () => setResult(await fn()));
  const smtp = settings.smtp;

  return (
    <div className="flex flex-col gap-5">
      {envOverride ? <p role="status" className="rounded-card border border-line bg-tint p-3 text-[14px] text-ink">This server sets <code className="font-mono">SMTP_URL</code> in its environment, which takes priority over the settings below.</p> : null}
      <form action={action} className="grid max-w-[640px] gap-4 sm:grid-cols-2">
        <fieldset className="sm:col-span-2">
          <legend className={label}>Mail server</legend>
          <div className="flex flex-col gap-2 text-[15px] text-ink">
            <label className="flex items-start gap-2"><input type="radio" name="mode" value="outbox" checked={mode === "outbox"} onChange={() => setMode("outbox")} className="mt-1" /><span><strong>Local outbox</strong> (default). Nothing is emailed. Invitation and reset links are saved on this computer and shown to the Super Admin, so a single machine or a LAN works with no mail server.</span></label>
            <label className="flex items-start gap-2"><input type="radio" name="mode" value="smtp" checked={mode === "smtp"} onChange={() => setMode("smtp")} className="mt-1" /><span><strong>SMTP server</strong>: your own server on the LAN (for example Mailpit or Postfix on <code className="font-mono">localhost:1025</code>) or a provider.</span></label>
          </div>
        </fieldset>
        {mode === "smtp" ? <>
          <div><label className={label} htmlFor="host">Host</label><input id="host" name="host" required defaultValue={smtp?.host ?? "localhost"} className={field} /></div>
          <div><label className={label} htmlFor="port">Port</label><input id="port" name="port" type="number" required min={1} max={65535} defaultValue={smtp?.port ?? 1025} className={field} /></div>
          <div><label className={label} htmlFor="smtpUser">User (optional)</label><input id="smtpUser" name="smtpUser" autoComplete="off" defaultValue={smtp?.user ?? ""} className={field} /></div>
          <div><label className={label} htmlFor="smtpPassword">Password {smtp?.hasPassword ? "(saved; leave empty to keep)" : ""}</label><input id="smtpPassword" name="smtpPassword" type="password" autoComplete="new-password" className={field} /></div>
          <label className="flex items-center gap-2 text-[15px] text-ink sm:col-span-2"><input type="checkbox" name="secure" defaultChecked={smtp?.secure ?? false} />Use TLS from the start (usually port 465)</label>
        </> : null}
        <div className="sm:col-span-2"><label className={label} htmlFor="from">Send from (optional)</label><input id="from" name="from" defaultValue={settings.from} placeholder="Orqestra <no-reply@yourcompany.com>" className={field} /></div>
        <div className="sm:col-span-2"><label className={label} htmlFor="mailPassword">Your password (to confirm)</label><input id="mailPassword" name="password" type="password" autoComplete="current-password" className={field} /></div>
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
          <button type="submit" disabled={pending} className="inline-flex h-11 items-center rounded-control bg-action px-5 text-[15px] font-medium text-on-action hover:bg-action-hover disabled:bg-chip disabled:text-muted">{pending ? "Saving…" : "Save mail settings"}</button>
          <button type="button" disabled={testing} onClick={() => run(testMailAction)} className={secondary}>Test connection</button>
          <button type="button" disabled={testing} onClick={() => run(sendTestMailAction)} className={secondary}>Send test message to me</button>
        </div>
        {state.error ? <p role="alert" className="text-[13px] text-danger sm:col-span-2">{state.error}</p> : null}
        {state.ok ? <p role="status" className="text-[13px] text-success sm:col-span-2">{state.ok}</p> : null}
        {result.error ? <p role="alert" className="text-[13px] text-danger sm:col-span-2">{result.error}</p> : null}
        {result.ok ? <p role="status" className="text-[13px] text-success sm:col-span-2">{result.ok}</p> : null}
      </form>
      <div>
        <h3 className="mb-2 text-[15px] font-semibold text-ink">Local outbox</h3>
        {outbox.length ? <ul className="divide-y divide-line rounded-card border border-line">
          {outbox.map((m) => <li key={m.id} className="p-3 text-[14px]">
            <details><summary className="cursor-pointer text-ink"><span className="font-medium">{m.subject}</span> · to {m.to} · <span className="text-muted">{new Date(m.at).toLocaleString()}</span></summary>
              <pre className="mt-2 whitespace-pre-wrap break-words font-mono text-[13px] text-ink">{m.text}</pre></details>
          </li>)}
        </ul> : <p className="text-[14px] text-muted">Nothing saved yet. Sign-in and reset links appear here when no SMTP server is set.</p>}
      </div>
    </div>
  );
}
