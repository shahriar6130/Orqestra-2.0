import Link from "next/link";
import { connection } from "next/server";
import { ArrowLeft } from "lucide-react";
import { ForgotForm } from "./ForgotForm";
import { staffEntry } from "@/lib/site-hosts";

export const instant = false;
const ENTRANCES = { "super-admin": "/super-admin", admin: "/admin", employee: "/employee" } as const;

export default async function ForgotPasswordPage({ searchParams }: { searchParams: Promise<{ from?: string }> }) {
  await connection();
  const { from } = await searchParams;
  const back = ENTRANCES[from as keyof typeof ENTRANCES] ?? staffEntry();
  return (
    <main className="flex min-h-dvh items-center justify-center bg-surface px-6 py-14">
      <div className="rise w-full max-w-[400px]">
        <Link href={back} aria-label="Back to sign in" className="mb-4 inline-grid size-11 place-items-center rounded-control text-ink hover:bg-tint"><ArrowLeft size={22} aria-hidden /></Link>
        <h1 className="font-display text-[34px] leading-tight text-ink">Reset your password</h1>
        <p className="mt-2 mb-8 text-[15px] text-muted">Enter the company email you sign in with.</p>
        <ForgotForm ownerEntrance={from === "super-admin"} />
      </div>
    </main>
  );
}
