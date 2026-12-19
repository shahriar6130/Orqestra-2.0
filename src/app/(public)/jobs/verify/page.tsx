import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { requireOffice } from "@/server/hiring/jobs-portal";
import { SetPasswordForm } from "@/components/jobs/AuthForms";
import { JobsFrame } from "@/components/jobs/JobsFrame";
import { MIN_PASSWORD, checkLink } from "@/server/hiring/candidate-auth";

export const instant = false;
export const metadata: Metadata = { title: "Confirm email", robots: { index: false } };

export default async function VerifyPage({ searchParams }: { searchParams: Promise<{ token?: string; next?: string }> }) {
  await connection();
  await requireOffice();
  const sp = await searchParams;
  const token = typeof sp.token === "string" ? sp.token.slice(0, 200) : "";
  const ok = token ? (await checkLink(token)) === "ok" : false;
  return (
    <JobsFrame>
      {ok ? (
        <>
          <h1 className="font-display text-[34px] leading-[42px] text-ink">Choose a password</h1>
          <p className="mb-7 mt-2 text-[15px] text-muted">This confirms your email. You will be signed in straight after.</p>
          <div className="border border-line bg-surface/90 p-6"><SetPasswordForm token={token} next={sp.next?.startsWith("/jobs") && !sp.next.startsWith("//") ? sp.next : "/jobs/me"} min={MIN_PASSWORD} /></div>
        </>
      ) : (
        <div role="alert" className="border border-line bg-surface p-8">
          <h1 className="font-display text-[26px] text-ink">This link is not valid any more</h1>
          <p className="mt-2 text-[15px] text-muted">Links work once and expire after a day.</p>
          <Link href="/jobs/forgot" className="mt-5 inline-flex h-11 items-center bg-action px-5 text-[15px] font-medium text-on-action hover:bg-action-hover">Send me a new link</Link>
        </div>
      )}
    </JobsFrame>
  );
}
