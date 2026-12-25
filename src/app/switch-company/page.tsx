import Link from "next/link";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { ReconnectForm } from "@/app/database-unavailable/ReconnectForm";
import { staffEntry } from "@/lib/site-hosts";
import { isLocalSetup } from "@/server/office-bootstrap";

export const instant = false;

export default async function SwitchCompanyPage() {
  await connection();
  if (!(await isLocalSetup())) redirect(staffEntry());
  return <main className="flex min-h-dvh items-center justify-center bg-surface px-6 py-14">
    <div className="w-full max-w-[520px]">
      <h1 className="font-display text-[34px] text-ink">Switch company</h1>
      <p className="mt-3 text-[15px] text-muted">Connect to an existing Orqestra company database, local or online. Your current company stays connected until the new connection is verified. No company data is deleted.</p>
      <ReconnectForm />
      <Link href={staffEntry()} className="mt-5 inline-flex min-h-11 items-center text-sm text-brand-strong underline underline-offset-4">Back to sign in</Link>
    </div>
  </main>;
}
