import Link from "next/link";
import { connection } from "next/server";
import { inspectToken } from "@/server/auth-tokens";
import { SetPasswordForm } from "./SetPasswordForm";
import { staffEntry } from "@/lib/site-hosts";

export const instant = false;

export default async function SetPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  await connection();
  const { token = "" } = await searchParams;
  const info = token ? await inspectToken(token) : { status: "invalid" as const };
  const bad = { invalid: "This link is not valid.", expired: "This link has expired. Ask your admin for a new one.", used: "This link has already been used." } as const;

  return (
    <main className="flex min-h-dvh items-center justify-center bg-surface px-6 py-14">
      <div className="rise w-full max-w-[400px]">
        {info.status === "ok" ? (
          <>
            <h1 className="font-display text-[36px] leading-[44px] text-ink">{info.kind === "RESET" ? "Choose a new password" : `Welcome${info.name ? `, ${info.name.split(" ")[0]}` : ""}`}</h1>
            <div className="mt-8"><SetPasswordForm token={token} /></div>
          </>
        ) : (
          <>
            <h1 className="font-display text-[36px] leading-[44px] text-ink">Link problem</h1>
            <p role="alert" className="mt-4 text-danger">{bad[info.status as keyof typeof bad]}</p>
            <Link href={staffEntry()} className="mt-6 inline-block text-brand-strong underline underline-offset-4">Back to sign in</Link>
          </>
        )}
      </div>
    </main>
  );
}
