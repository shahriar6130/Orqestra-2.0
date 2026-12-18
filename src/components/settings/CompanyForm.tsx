"use client";
// Issues #53 and #41: company details, the email domain and DNS server, with a DNS check.
import { CheckCircle2, CircleAlert, CircleDashed } from "lucide-react";
import { useActionState, useState, useTransition } from "react";
import { checkDnsAction, saveCompanyAction, type CompanyState, type DnsState } from "@/app/(app)/settings/company-actions";
import { INDUSTRIES, SIZE_BANDS } from "@/lib/setup-schema";

const field = "h-11 w-full rounded-control border border-line bg-surface px-3 text-[15px] text-ink outline-none focus:border-brand";
const label = "mb-1.5 block text-[13px] font-medium text-ink";

export type CompanyFormProps = {
  company: { name: string; legalName: string | null; industry: string | null; sizeBand: string | null; address: string | null; phone: string | null; website: string | null; country: string; emailDomain: string | null; dnsServer: string | null };
  suggestedDomain: string | null;
};

export function CompanyForm({ company, suggestedDomain }: CompanyFormProps) {
  const [state, action, pending] = useActionState<CompanyState, FormData>(saveCompanyAction, {});
  const [domain, setDomain] = useState(company.emailDomain ?? suggestedDomain ?? "");
  const [server, setServer] = useState(company.dnsServer ?? "");
  const [dns, setDns] = useState<DnsState>({});
  const [checking, startCheck] = useTransition();
  const Icon = { ok: CheckCircle2, missing: CircleDashed, error: CircleAlert } as const;
  const tone = { ok: "text-success", missing: "text-warning", error: "text-danger" } as const;

  return (
    <div className="flex flex-col gap-5">
      <form action={action} className="grid max-w-[720px] gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2"><label className={label} htmlFor="c-name">Company name</label><input id="c-name" name="name" required defaultValue={company.name} className={field} /></div>
        <div><label className={label} htmlFor="c-legal">Legal name</label><input id="c-legal" name="legalName" defaultValue={company.legalName ?? ""} className={field} /></div>
        <div><label className={label} htmlFor="c-web">Website</label><input id="c-web" name="website" placeholder="https://" defaultValue={company.website ?? ""} className={field} /></div>
        <div><label className={label} htmlFor="c-ind">Industry</label><select id="c-ind" name="industry" defaultValue={company.industry ?? ""} className={field}><option value="">Not set</option>{INDUSTRIES.map((i) => <option key={i}>{i}</option>)}</select></div>
        <div><label className={label} htmlFor="c-size">Company size</label><select id="c-size" name="sizeBand" defaultValue={company.sizeBand ?? ""} className={field}><option value="">Not set</option>{SIZE_BANDS.map((i) => <option key={i}>{i}</option>)}</select></div>
        <div><label className={label} htmlFor="c-phone">Phone</label><input id="c-phone" name="phone" defaultValue={company.phone ?? ""} className={field} /></div>
        <div><label className={label} htmlFor="c-country">Country code</label><input id="c-country" name="country" maxLength={2} defaultValue={company.country} className={field} /></div>
        <div className="sm:col-span-2"><label className={label} htmlFor="c-addr">Address</label><input id="c-addr" name="address" defaultValue={company.address ?? ""} className={field} /></div>

        <div className="sm:col-span-2 mt-2 border-t border-line pt-4"><h3 className="text-[15px] font-semibold text-ink">Email domain and DNS</h3></div>
        <div>
          <label className={label} htmlFor="c-domain">Company email domain</label>
          <input id="c-domain" name="emailDomain" value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="company.com" className={field} />
          <p className="mt-1 text-[13px] text-muted">Sign-in addresses look like first.last@{domain || "company.com"}.{suggestedDomain && domain !== suggestedDomain ? <> <button type="button" className="text-brand-strong underline" onClick={() => setDomain(suggestedDomain)}>Use {suggestedDomain}</button></> : null}</p>
        </div>
        <div>
          <label className={label} htmlFor="c-dns">Local DNS server (optional)</label>
          <input id="c-dns" name="dnsServer" value={server} onChange={(e) => setServer(e.target.value)} placeholder="192.168.1.1" className={field} />
          <p className="mt-1 text-[13px] text-muted">Used by the DNS check. Leave empty to use this computer&rsquo;s DNS.</p>
        </div>

        <div className="sm:col-span-2"><label className={label} htmlFor="c-pass">Your password (to confirm)</label><input id="c-pass" name="password" type="password" autoComplete="current-password" className={field} /></div>
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
          <button type="submit" disabled={pending} className="inline-flex h-11 items-center rounded-control bg-action px-5 text-[15px] font-medium text-on-action hover:bg-action-hover disabled:bg-chip disabled:text-muted">{pending ? "Saving…" : "Save company details"}</button>
          <button type="button" disabled={checking} onClick={() => startCheck(async () => setDns(await checkDnsAction(domain, server)))} className="inline-flex h-10 items-center rounded-control border border-line px-4 text-[15px] text-ink hover:bg-tint disabled:opacity-60">{checking ? "Checking…" : "Check DNS"}</button>
        </div>
        {state.error ? <p role="alert" className="text-[13px] text-danger sm:col-span-2">{state.error}</p> : null}
        {state.ok ? <p role="status" className="text-[13px] text-success sm:col-span-2">{state.ok}</p> : null}
        {dns.error ? <p role="alert" className="text-[13px] text-danger sm:col-span-2">{dns.error}</p> : null}
      </form>
      {dns.rows ? <div className="overflow-x-auto">
        <table className="w-full text-left text-[14px]">
          <caption className="sr-only">DNS check results</caption>
          <thead className="text-[13px] text-muted"><tr><th className="pb-2 pr-3 font-medium">Check</th><th className="pb-2 pr-3 font-medium">Name</th><th className="pb-2 font-medium">Result</th></tr></thead>
          <tbody className="divide-y divide-line">{dns.rows.map((r) => { const I = Icon[r.status]; return (
            <tr key={r.check}><td className="py-2 pr-3 text-ink">{r.check}</td><td className="py-2 pr-3 font-mono break-all">{r.name}</td>
              <td className={`py-2 ${tone[r.status]}`}><span className="inline-flex items-start gap-1.5"><I size={15} aria-hidden className="mt-0.5 shrink-0" /><span className="break-all">{r.status === "ok" ? "Found: " : ""}{r.detail}</span></span></td></tr>); })}</tbody>
        </table>
      </div> : null}
    </div>
  );
}
