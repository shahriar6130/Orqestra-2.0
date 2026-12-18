// Issues #53 and #41: Super Admin edits the company profile, its email domain and the DNS server,
// and can check that the domain's mail records exist. Orqestra only reads DNS; it never changes it.
import { Resolver } from "node:dns/promises";
import net from "node:net";
import { z } from "zod";
import { normalizeDomain } from "@/lib/company-email";
import { INDUSTRIES, SIZE_BANDS } from "@/lib/setup-schema";
import { rolesFor } from "@/lib/roles";
import { db } from "@/server/db";
import { emit } from "@/server/events";
import { requireRole } from "@/server/guard";

const blank = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v);
const text = (max: number) => z.preprocess(blank, z.string().trim().max(max).optional());

export const CompanyProfileSchema = z.object({
  name: z.string().trim().min(2, "Enter the company name.").max(120),
  legalName: text(160),
  industry: z.preprocess(blank, z.enum(INDUSTRIES).optional()),
  sizeBand: z.preprocess(blank, z.enum(SIZE_BANDS).optional()),
  address: text(300),
  phone: text(40),
  website: z.preprocess(blank, z.string().trim().max(200).url("Enter a full web address, starting with https://").optional()),
  country: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/, "Use a two-letter country code, for example BD.").default("BD"),
  emailDomain: z.preprocess(blank, z.string().transform((v, ctx) => {
    const d = normalizeDomain(v);
    if (!d) ctx.addIssue({ code: "custom", message: "Enter a domain such as company.com." });
    return d ?? "";
  }).optional()),
  dnsServer: z.preprocess(blank, z.string().trim().refine((v) => net.isIP(v) !== 0, "Enter the DNS server as an IP address, for example 192.168.1.1.").optional()),
});
export type CompanyProfileInput = z.infer<typeof CompanyProfileSchema>;

export class ProfileError extends Error {}

export async function getCompanyProfile() {
  await requireRole(...rolesFor("data.manage"));
  return db.organisation.findFirst({ select: { id: true, name: true, legalName: true, industry: true, sizeBand: true, address: true, phone: true, website: true, country: true, emailDomain: true, dnsServer: true } });
}

export async function updateCompanyProfile(raw: unknown): Promise<string[]> {
  const actor = await requireRole(...rolesFor("data.manage"));
  const parsed = CompanyProfileSchema.safeParse(raw);
  if (!parsed.success) throw new ProfileError(parsed.error.issues[0]?.message ?? "Check the details and try again.");
  const org = await db.organisation.findFirst({ select: { id: true } });
  if (!org) throw new ProfileError("No company is set up yet.");
  const d = parsed.data;
  const data = {
    name: d.name, legalName: d.legalName ?? null, industry: d.industry ?? null, sizeBand: d.sizeBand ?? null, address: d.address ?? null,
    phone: d.phone ?? null, website: d.website ?? null, country: d.country, emailDomain: d.emailDomain || null, dnsServer: d.dnsServer ?? null,
  };
  await db.organisation.update({ where: { id: org.id }, data });
  await emit(actor.id, "settings.updated", "Organisation", org.id, { fields: Object.keys(data) });
  return Object.keys(data);
}

// ---------- DNS check ----------

export type DnsRow = { check: string; name: string; status: "ok" | "missing" | "error"; detail: string };

const MISSING = new Set(["ENODATA", "ENOTFOUND"]);

async function lookup<T>(fn: () => Promise<T>): Promise<{ value?: T; status: "ok" | "missing" | "error"; error?: string }> {
  try { return { value: await fn(), status: "ok" }; }
  catch (e) {
    const code = (e as { code?: string }).code ?? "";
    return MISSING.has(code) ? { status: "missing" } : { status: "error", error: code === "ETIMEOUT" ? "The DNS server did not answer in time." : code === "ECONNREFUSED" ? "The DNS server refused the connection." : `Lookup failed${code ? ` (${code})` : ""}.` };
  }
}

export async function checkDomainDns(domainInput: string, serverInput?: string | null): Promise<DnsRow[]> {
  await requireRole(...rolesFor("data.manage"));
  const domain = normalizeDomain(domainInput);
  if (!domain) throw new ProfileError("Enter a domain such as company.com first.");
  const resolver = new Resolver({ timeout: 3000, tries: 1 });
  const server = serverInput?.trim();
  if (server) {
    if (!net.isIP(server)) throw new ProfileError("Enter the DNS server as an IP address.");
    resolver.setServers([server]);
  }
  const rows: DnsRow[] = [];
  const row = (check: string, name: string, r: { status: DnsRow["status"]; error?: string }, ok: string, missing: string) =>
    rows.push({ check, name, status: r.status, detail: r.status === "ok" ? ok : r.status === "missing" ? missing : (r.error ?? "Lookup failed.") });

  const mx = await lookup(() => resolver.resolveMx(domain));
  const mxList = (mx.value ?? []).sort((a, b) => a.priority - b.priority);
  const mxOk = mx.status === "ok" && mxList.length > 0;
  row("Mail delivery (MX)", domain, mxOk ? mx : { status: mx.status === "ok" ? "missing" : mx.status, error: mx.error }, mxList.map((m) => `${m.priority} ${m.exchange}`).join(", "), "No MX record. Mail for this domain cannot be delivered.");

  if (mxOk) {
    const host = mxList[0].exchange;
    const a = await lookup(() => resolver.resolve4(host));
    row("Mail server address (A)", host, a, (a.value ?? []).join(", "), "The mail host has no IPv4 address.");
  }

  const txt = await lookup(() => resolver.resolveTxt(domain));
  const spf = (txt.value ?? []).map((p) => p.join("")).find((t) => t.toLowerCase().startsWith("v=spf1"));
  row("Sender policy (SPF)", domain, txt.status === "ok" && !spf ? { status: "missing" } : txt, spf ?? "", "No SPF record. Receivers may treat your mail as spam.");

  const dmarcName = `_dmarc.${domain}`;
  const dm = await lookup(() => resolver.resolveTxt(dmarcName));
  const dmarc = (dm.value ?? []).map((p) => p.join("")).find((t) => t.toUpperCase().startsWith("V=DMARC1"));
  row("Failure policy (DMARC)", dmarcName, dm.status === "ok" && !dmarc ? { status: "missing" } : dm, dmarc ?? "", "No DMARC record (recommended, not required).");
  return rows;
}
