"use client";
// The public website: an on/off switch that takes effect straight away, and a few lines of text.
import { ExternalLink } from "lucide-react";
import { useActionState, useOptimistic, useState, useTransition } from "react";
import { savePortalAddressAction, saveWebsiteTextAction, toggleWebsiteAction, type WebsiteState } from "@/app/(app)/settings/website-actions";
import { WEBSITE_LIMITS } from "@/lib/website";

const field = "w-full border border-line bg-surface px-3 py-2 text-[15px] text-ink outline-none focus:border-brand";
const label = "mb-1.5 block text-[13px] font-medium text-ink";

type Props = { active: boolean; headline: string; intro: string; about: string; contact: string; defaults: { headline: string; intro: string }; portalOrigin: string };

export function WebsiteForm({ active, headline, intro, about, contact, defaults, portalOrigin }: Props) {
  const [live, setLive] = useOptimistic(active);
  const [busy, start] = useTransition();
  const [toggleMsg, setToggleMsg] = useState<WebsiteState>({});
  const [state, action, saving] = useActionState<WebsiteState, FormData>(saveWebsiteTextAction, {});
  const [addressState, addressAction, addressSaving] = useActionState<WebsiteState, FormData>(savePortalAddressAction, {});

  const flip = () => start(async () => {
    const next = !live;
    setLive(next); setToggleMsg({});
    const r = await toggleWebsiteAction(next);
    setToggleMsg(r); // the page refreshes with the saved value; on failure the optimistic value snaps back
  });

  return (
    <div className="grid max-w-[720px] gap-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border border-line bg-white/60 p-5">
        <div className="min-w-0">
          <p className="text-[16px] font-medium text-ink">Public website</p>
          <p className="text-[14px] text-muted">{live ? "Live. Visitors can browse jobs, create accounts, apply and take interviews." : "Off. Visitors see a short “closed for now” page. Staff are not affected."}</p>
        </div>
        <span className="ml-auto text-[14px] font-medium text-ink" aria-hidden>{live ? "Live" : "Off"}</span>
        <button type="button" role="switch" aria-checked={live} aria-label="Public website is live" disabled={busy} onClick={flip}
          className={`relative inline-flex h-8 w-14 shrink-0 items-center transition-colors duration-base disabled:opacity-60 ${live ? "bg-brand-strong" : "bg-[#b4c4ca]"}`}>
          <span aria-hidden className={`absolute left-1 size-6 bg-white shadow transition-transform duration-base ${live ? "translate-x-6" : "translate-x-0"}`} />
        </button>
        <div className="w-full">
          <a href={`${portalOrigin}/jobs`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-[14px] text-brand-strong underline underline-offset-4">Open candidate portal<ExternalLink size={14} aria-hidden /></a>
          {toggleMsg.error ? <p role="alert" className="mt-2 text-[13px] text-danger">{toggleMsg.error}</p> : null}
          {toggleMsg.ok ? <p role="status" className="mt-2 text-[13px] text-success">{toggleMsg.ok}</p> : null}
        </div>
      </div>

      <form action={addressAction} className="grid gap-3 border border-line p-5">
        <div><h3 className="text-[15px] font-semibold text-ink">Candidate portal address</h3><p className="mt-1 text-[14px] text-muted">Candidates use this address in sign-up and interview links. For a local demo, use localhost; only this computer can open it.</p></div>
        <label className={label} htmlFor="portal-origin">Portal address</label>
        <input id="portal-origin" name="portalOrigin" type="url" defaultValue={portalOrigin} placeholder="https://jobs.example.com" className={`${field} h-11`} />
        <p className="text-[13px] text-muted">For a public portal, point your domain to this server and configure HTTPS first. Changing this address does not set up hosting or DNS. Clear the field to use the server default.</p>
        <p className="break-all text-[13px] text-muted">Current jobs link: {portalOrigin}/jobs</p>
        <div className="flex flex-wrap items-center gap-3"><button type="submit" disabled={addressSaving} className="inline-flex h-11 items-center bg-action px-5 text-[15px] font-medium text-on-action hover:bg-action-hover disabled:bg-chip disabled:text-muted">{addressSaving ? "Saving…" : "Save address"}</button>{addressState.error ? <p role="alert" className="text-[13px] text-danger">{addressState.error}</p> : null}{addressState.ok ? <p role="status" className="text-[13px] text-success">{addressState.ok}</p> : null}</div>
      </form>

      <form action={action} className="grid gap-5">
        <h3 className="text-[15px] font-semibold text-ink">Text on the website</h3>
        <div><label className={label} htmlFor="w-headline">Headline</label><input id="w-headline" name="headline" defaultValue={headline} maxLength={WEBSITE_LIMITS.headline} placeholder={defaults.headline} className={`${field} h-11`} /><p className="mt-1 text-[12px] text-muted">Empty uses “{defaults.headline}”.</p></div>
        <div><label className={label} htmlFor="w-intro">Short intro</label><textarea id="w-intro" name="intro" defaultValue={intro} rows={3} maxLength={WEBSITE_LIMITS.intro} placeholder={defaults.intro} className={field} /><p className="mt-1 text-[12px] text-muted">Up to {WEBSITE_LIMITS.intro} characters. Empty uses the standard welcome text.</p></div>
        <div><label className={label} htmlFor="w-about">About us (optional)</label><textarea id="w-about" name="about" defaultValue={about} rows={4} maxLength={WEBSITE_LIMITS.about} placeholder="A few lines about the company and what it is like to work here." className={field} /></div>
        <div><label className={label} htmlFor="w-contact">Contact email for candidates (optional)</label><input id="w-contact" name="contact" type="email" defaultValue={contact} maxLength={WEBSITE_LIMITS.contact} placeholder="jobs@yourcompany.com" className={`${field} h-11 max-w-[360px]`} /></div>
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" disabled={saving} className="inline-flex h-11 items-center bg-action px-5 text-[15px] font-medium text-on-action hover:bg-action-hover disabled:bg-chip disabled:text-muted">{saving ? "Saving…" : "Save text"}</button>
          {state.error ? <p role="alert" className="text-[13px] text-danger">{state.error}</p> : null}
          {state.ok ? <p role="status" className="text-[13px] text-success">{state.ok}</p> : null}
        </div>
      </form>
    </div>
  );
}
