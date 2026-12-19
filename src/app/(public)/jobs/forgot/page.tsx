import type { Metadata } from "next";
import { ForgotForm } from "@/components/jobs/AuthForms";
import { connection } from "next/server";
import { JobsFrame } from "@/components/jobs/JobsFrame";
import { requireOffice } from "@/server/hiring/jobs-portal";

export const instant = false;
export const metadata: Metadata = { title: "Forgot password" };

export default async function ForgotPage() {
  await connection();
  await requireOffice();
  return (
    <JobsFrame>
      <h1 className="font-display text-[34px] leading-[42px] text-ink">Choose a new password</h1>
      <p className="mb-7 mt-2 text-[15px] text-muted">Enter your email and we will send you a link.</p>
      <div className="border border-line bg-surface/90 p-6"><ForgotForm /></div>
    </JobsFrame>
  );
}
