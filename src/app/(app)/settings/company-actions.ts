"use server";
// Issues #53 and #41: Super Admin edits company details, the email domain and the DNS server,
// then checks DNS. Saving needs the person's password again.
import { revalidatePath } from "next/cache";
import { confirmPassword } from "@/server/confirm-password";
import { Forbidden } from "@/server/guard";
import { checkDomainDns, ProfileError, updateCompanyProfile, type DnsRow } from "@/server/org/profile";

export type CompanyState = { error?: string; ok?: string };
export type DnsState = { error?: string; rows?: DnsRow[] };

export async function saveCompanyAction(_prev: CompanyState, form: FormData): Promise<CompanyState> {
  const check = await confirmPassword(form.get("password"));
  if (!check.ok) return { error: check.error };
  try {
    const raw = Object.fromEntries([...form.entries()].filter(([k]) => k !== "password" && !k.startsWith("$ACTION")));
    await updateCompanyProfile(raw);
    revalidatePath("/settings");
    revalidatePath("/employees/new");
    return { ok: "Company details saved." };
  } catch (error) {
    if (error instanceof Forbidden) return { error: "Only a Super Admin can change company details." };
    if (error instanceof ProfileError) return { error: error.message };
    throw error;
  }
}

export async function checkDnsAction(domain: string, server: string): Promise<DnsState> {
  try { return { rows: await checkDomainDns(domain, server) }; }
  catch (error) {
    if (error instanceof Forbidden) return { error: "Only a Super Admin can check DNS." };
    if (error instanceof ProfileError) return { error: error.message };
    throw error;
  }
}
