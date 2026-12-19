import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { isWebsiteActive } from "@/server/org/website";
import { CareersFrame } from "@/components/hiring/CareersFrame";
import { tc } from "@/lib/careers-text";
import { listOpenJobs, localeOf } from "@/server/hiring/careers";
import { getOrganisation } from "@/server/org/setup";

// Public list of OPEN jobs (M13, FR-M13-01). No sign-in; server-rendered, no client JavaScript.
export const instant = false;
export const metadata: Metadata = { title: "Careers" };

export default async function CareersPage({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  await connection();
  if (!(await isWebsiteActive())) redirect("/jobs/closed");
  const lang = localeOf((await searchParams).lang);
  const [org, jobs] = await Promise.all([getOrganisation(), listOpenJobs()]);
  const name = org?.name ?? "Orqestra";
  const q = lang === "bn" ? "?lang=bn" : "";

  return (
    <CareersFrame org={{ name, logoUrl: org?.logoPath ? "/api/branding/logo" : undefined }} lang={lang} path="/careers">
      <h1 className="font-display text-[36px] leading-[44px] text-ink">{tc("careers.title", lang)}</h1>
      <p className="mt-2 text-[15px] text-muted">{tc("careers.intro", lang, { org: name })}</p>
      {jobs.length === 0 ? (
        <p className="mt-8 rounded-card border border-line bg-surface p-6 text-[15px] text-ink">{tc("careers.none", lang)}</p>
      ) : (
        <ul className="mt-8 space-y-3">
          {jobs.map((j) => (
            <li key={j.id}>
              <Link
                href={`/careers/${j.id}${q}`}
                className="block rounded-card border border-line bg-surface p-5 transition-colors duration-fast ease-standard hover:border-brand focus-visible:border-brand"
              >
                <span className="block text-[17px] font-semibold text-ink">{j.title}</span>
                <span className="mt-1 block text-[14px] text-muted">
                  {[j.department, tc(`careers.mode.${j.workMode}`, lang)].filter(Boolean).join(" · ")}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </CareersFrame>
  );
}
