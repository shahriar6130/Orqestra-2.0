import { Clock } from "lucide-react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { JobsFrame } from "@/components/jobs/JobsFrame";
import { siteState } from "@/server/hiring/jobs-portal";

export const instant = false;
export const metadata: Metadata = { title: "Not available yet", robots: { index: false } };

export default async function ClosedPage() {
  await connection();
  const state = await siteState();
  if (state.ready && state.site.active) redirect("/jobs");

  // Nothing is configured yet: say nothing about the company or the software, and offer nothing to click.
  if (!state.ready) {
    return (
      <main className="grid min-h-dvh place-items-center bg-bg px-6">
        <div role="status" className="max-w-md text-center">
          <Clock size={32} strokeWidth={1.3} aria-hidden className="mx-auto text-brand-strong" />
          <h1 className="mt-4 font-display text-[30px] leading-[38px] text-ink">This website is not available yet</h1>
          <p className="mt-3 text-[15px] leading-7 text-muted">Please check back later.</p>
        </div>
      </main>
    );
  }
  const site = state.site;
  return (
    <JobsFrame closed>
      <div role="status" className="border border-line bg-surface/90 p-10 text-center">
        <Clock size={32} strokeWidth={1.3} aria-hidden className="mx-auto text-brand-strong" />
        <h1 className="mt-4 font-display text-[30px] leading-[38px] text-ink">{site.company} is not taking applications right now</h1>
        <p className="mx-auto mt-3 max-w-[48ch] text-[15px] leading-7 text-muted">Our jobs website is closed for the moment. Please check back soon.{site.contact ? <> If you have a question, write to <a href={`mailto:${site.contact}`} className="text-brand-strong underline underline-offset-4">{site.contact}</a>.</> : null}</p>
      </div>
    </JobsFrame>
  );
}
