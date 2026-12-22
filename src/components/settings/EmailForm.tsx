"use client";
// Settings → Email: choose how Orqestra sends email (Brevo API, or the local outbox), test it, and read the mailbox.
// In the public demo nothing is sent: the mailbox below lists every message, with its links and codes ready to use.
import { Copy, ExternalLink } from "lucide-react";
import { useActionState, useState, useTransition } from "react";
import { saveMailAction, sendTestMailAction, testMailAction, type MailFormState } from "@/app/(app)/settings/mail-actions";
import { AutoRefresh } from "@/components/mail/AutoRefresh";
import { extractCodes, extractLinks } from "@/lib/mail-extract";

const field = "h-11 w-full rounded-control border border-line bg-surface px-3 text-[15px] text-ink outline-none focus:border-brand";
const label = "mb-1.5 block text-[13px] font-medium text-ink";
const secondary = "inline-flex h-10 items-center rounded-control border border-line px-4 text-[15px] text-ink hover:bg-tint disabled:opacity-60";

export type Message = { id: string; to: string; subject: string; text: string; at: string };
export type MailFormProps = {
  settings: { mode: "outbox" | "brevo"; from: string; hasKey: boolean };
  envOverride: boolean;
  demo: boolean;
  outbox: Message[];
};

function CopyButton({ value }: { value: string }) {
  const [done, setDone] = useState(false);
  return <button type="button" onClick={() => { void navigator.clipboard?.writeText(value); setDone(true); window.setTimeout(() => setDone(false), 1500); }} className="inline-flex h-8 items-center gap-1.5 rounded-control border border-line px-2.5 text-[13px] text-ink hover:bg-tint"><Copy size={13} aria-hidden />{done ? "Copied" : "Copy"}</button>;
}

function Mailbox({ messages, demo }: { messages: Message[]; demo: boolean }) {
  return (
    <section aria-labelledby="mailbox-h">
      {demo ? <AutoRefresh every={6000} min={3000} /> : null}
      <h3 id="mailbox-h" className="mb-1 text-[16px] font-semibold text-ink">{demo ? "Demo mailbox" : "Local outbox"}</h3>
      <p className="mb-3 max-w-[70ch] text-[14px] text-muted">{demo ? "Nothing is emailed in the demo. Every message the app would send appears here within seconds: sign-up confirmations, password links, interview and application emails. Open the link or copy the code to carry on." : "Sign-in and reset links are saved here when no email service is set."}</p>
      {messages.length ? (
        <ul className="divide-y divide-line rounded-card border border-line">
          {messages.map((m, i) => {
            const links = extractLinks(m.text), codes = extractCodes(m.text);
            return (
              <li key={m.id} className="p-4 text-[14px]">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <p className="font-medium text-ink">{m.subject}</p>
                  <p className="text-[13px] text-muted">to {m.to} · {new Date(m.at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}</p>
                </div>
                {codes.length || links.length ? (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {codes.map((c) => <span key={c} className="inline-flex items-center gap-2"><code className="rounded-control bg-tint px-3 py-1 font-mono text-[18px] tracking-[0.2em] text-ink">{c}</code><CopyButton value={c} /></span>)}
                    {links.map((l) => <a key={l} href={l} className="inline-flex h-9 items-center gap-1.5 rounded-control bg-action px-3.5 text-[14px] font-medium text-on-action hover:bg-action-hover"><ExternalLink size={14} aria-hidden />Open the link</a>)}
                  </div>
                ) : null}
                <details className="mt-3" open={demo && i === 0 && !links.length && !codes.length}><summary className="cursor-pointer text-[13px] text-brand-strong">Show the whole message</summary><pre className="mt-2 whitespace-pre-wrap break-words font-mono text-[13px] text-ink">{m.text}</pre></details>
              </li>
            );
          })}
        </ul>
      ) : <p className="rounded-card border border-line p-4 text-[14px] text-muted">{demo ? "No messages yet. Apply to a role, sign up as a candidate or send a reset link, and the email shows up here." : "Nothing saved yet."}</p>}
    </section>
  );
}

export function EmailForm({ settings, envOverride, demo, outbox }: MailFormProps) {
  const [state, action, pending] = useActionState<MailFormState, FormData>(saveMailAction, {});
  const [mode, setMode] = useState(settings.mode);
  const [result, setResult] = useState<MailFormState>({});
  const [testing, startTest] = useTransition();
  const run = (fn: () => Promise<MailFormState>) => startTest(async () => setResult(await fn()));

  if (demo) return <div className="flex flex-col gap-5"><Mailbox messages={outbox} demo /></div>;

  return (
    <div className="flex flex-col gap-5">
      {envOverride ? <p role="status" className="rounded-card border border-line bg-tint p-3 text-[14px] text-ink">This server sets <code className="font-mono">BREVO_API_KEY</code> in its environment, which takes priority over what you save here.</p> : null}
      <form action={action} className="grid max-w-[640px] gap-4 sm:grid-cols-2">
        <fieldset className="sm:col-span-2">
          <legend className={label}>How to send email</legend>
          <div className="flex flex-col gap-2 text-[15px] text-ink">
            <label className="flex items-start gap-2"><input type="radio" name="mode" value="brevo" checked={mode === "brevo"} onChange={() => setMode("brevo")} className="mt-1" /><span><strong>Brevo</strong>: a hosted email service with a free plan. Real emails to candidates and staff.</span></label>
            <label className="flex items-start gap-2"><input type="radio" name="mode" value="outbox" checked={mode === "outbox"} onChange={() => setMode("outbox")} className="mt-1" /><span><strong>Local outbox</strong>: nothing is emailed; sign-in links are saved on this computer. Fine for a single machine or a trial.</span></label>
          </div>
        </fieldset>
        {mode === "brevo" ? <>
          <div className="sm:col-span-2"><label className={label} htmlFor="apiKey">Brevo API key {settings.hasKey ? "(saved; leave empty to keep)" : ""}</label><input id="apiKey" name="apiKey" type="password" autoComplete="new-password" placeholder={settings.hasKey ? "••••••••••••" : "xkeysib-…"} className={field} /><p className="mt-1 text-[12px] text-muted">In Brevo: your name (top right) → SMTP &amp; API → API keys → Generate a new API key.</p></div>
          <div className="sm:col-span-2"><label className={label} htmlFor="from">Send from</label><input id="from" name="from" required defaultValue={settings.from} placeholder="Orqestra <hr@yourcompany.com>" className={field} /><p className="mt-1 text-[12px] text-muted">The address must be a sender you verified in Brevo (Senders, domains &amp; dedicated IPs → Senders).</p></div>
        </> : <div className="sm:col-span-2"><label className={label} htmlFor="from">Send from (optional)</label><input id="from" name="from" defaultValue={settings.from} placeholder="Orqestra <no-reply@yourcompany.com>" className={field} /></div>}
        <div className="sm:col-span-2"><label className={label} htmlFor="mailPassword">Your password (to confirm)</label><input id="mailPassword" name="password" type="password" autoComplete="current-password" className={field} /></div>
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
          <button type="submit" disabled={pending} className="inline-flex h-11 items-center rounded-control bg-action px-5 text-[15px] font-medium text-on-action hover:bg-action-hover disabled:bg-chip disabled:text-muted">{pending ? "Saving…" : "Save"}</button>
          <button type="button" disabled={testing} onClick={() => run(testMailAction)} className={secondary}>Test connection</button>
          <button type="button" disabled={testing} onClick={() => run(sendTestMailAction)} className={secondary}>Send test message to me</button>
        </div>
        {state.error ? <p role="alert" className="text-[13px] text-danger sm:col-span-2">{state.error}</p> : null}
        {state.ok ? <p role="status" className="text-[13px] text-success sm:col-span-2">{state.ok}</p> : null}
        {result.error ? <p role="alert" className="text-[13px] text-danger sm:col-span-2">{result.error}</p> : null}
        {result.ok ? <p role="status" className="text-[13px] text-success sm:col-span-2">{result.ok}</p> : null}
      </form>
      <Mailbox messages={outbox} demo={false} />
    </div>
  );
}
