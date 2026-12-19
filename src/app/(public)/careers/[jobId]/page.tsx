import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { isWebsiteActive } from "@/server/org/website";
import { CareersFrame } from "@/components/hiring/CareersFrame";
import { PublicApplyForm } from "@/components/hiring/PublicApplyForm";
import { tc } from "@/lib/careers-text";
import { getOpenJob, localeOf } from "@/server/hiring/careers";
import { readNotice } from "@/server/hiring/consent";
import { getOrganisation } from "@/server/org/setup";

// Public job page with the application form (M13, FR-M13-01, -02). No sign-in.
export const instant = false;
export const metadata: Metadata = { title: "Careers" };

export default async function CareersJobPage({ params, searchParams }: { params: Promise<{ jobId: string }>; searchParams: Promise<{ lang?: string }> }) {
  await connection();
  if (!(await isWebsiteActive())) redirect("/jobs/closed");
  const [{ jobId }, sp] = await Promise.all([params, searchParams]);
  const lang = localeOf(sp.lang);
  const [org, job] = await Promise.all([getOrganisation(), getOpenJob(jobId)]);
  const name = org?.name ?? "Orqestra";
  const frame = { name, logoUrl: org?.logoPath ? "/api/branding/logo" : undefined };
  const back = (
    <Link href={lang === "bn" ? "/careers?lang=bn" : "/careers"} className="text-[14px] text-brand-strong underline underline-offset-2">
      ← {tc("careers.back", lang)}
    </Link>
  );

  if (!job) {
    return (
      <CareersFrame org={frame} lang={lang} path={`/careers/${encodeURIComponent(jobId)}`}>
        {back}
        <p role="status" className="mt-6 rounded-card border border-line bg-surface p-6 text-[15px] text-ink">{tc("careers.notFound", lang)}</p>
      </CareersFrame>
    );
  }

  const notice = await readNotice(lang).catch(() => readNotice("en"));
  return (
    <CareersFrame org={frame} lang={lang} path={`/careers/${job.id}`}>
      {back}
      <h1 className="mt-4 font-display text-[36px] leading-[44px] text-ink">{job.title}</h1>
      <p className="mt-1 text-[14px] text-muted">{[job.department, tc(`careers.mode.${job.workMode}`, lang)].filter(Boolean).join(" · ")}</p>
      <div className="mt-6 whitespace-pre-line text-[15px] leading-7 text-ink">{job.description}</div>

      {job.criteria.length > 0 ? (
        <section className="mt-8">
          <h2 className="text-[17px] font-semibold text-ink">{tc("careers.lookFor", lang)}</h2>
          <ul className="mt-3 list-disc space-y-1 pl-5 text-[15px] text-ink">
            {job.criteria.map((c) => (
              <li key={c.label}>
                {c.label}
                {c.must ? <span className="ml-2 rounded-full bg-tint px-2 py-0.5 text-[12px] text-brand-strong">{tc("careers.must", lang)}</span> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section aria-labelledby="apply" className="mt-10 max-w-[560px] rounded-card border border-line bg-surface p-6">
        <h2 id="apply" className="text-[20px] font-semibold text-ink">{tc("careers.apply", lang)}</h2>
        <div className="mt-4">
          <PublicApplyForm jobId={job.id} lang={lang} org={name} notice={{ version: notice.version ?? "n/a", body: notice.body }} />
        </div>
      </section>
    </CareersFrame>
  );
}
