import { ArrowRight, ArrowUpRight, ChevronDown, FileUp, Mic, Search, UserCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { JobsFrame } from "@/components/jobs/JobsFrame";
import { interviewMinutes } from "@/lib/job-text";
import { WORK_MODES, requireOffice, searchJobs } from "@/server/hiring/jobs-portal";

export const instant = false;
export const metadata: Metadata = { title: "Opportunities" };

const MODE: Record<string, string> = { remote: "Remote", hybrid: "Hybrid", onsite: "On-site" };
const date = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const STEPS = [
  { icon: FileUp, title: "Apply in a minute", text: "Create a profile, attach your résumé and tell us why this role." },
  { icon: Mic, title: "Talk to our AI interviewer", text: "A short conversation, by voice or in writing, whenever suits you. No scheduling." },
  { icon: UserCheck, title: "A person decides", text: "The AI never scores or rejects you. Someone on the team reads your answers and replies." },
] as const;
const sel = "h-11 w-full min-w-0 border border-line bg-white px-3 text-[15px] text-ink outline-none focus:border-brand";

export default async function JobsPage({ searchParams }: { searchParams: Promise<{ q?: string; mode?: string; dept?: string }> }) {
  await connection();
  const site = await requireOffice();
  const sp = await searchParams;
  const filtered = Boolean(sp.q || sp.mode || sp.dept);
  const found = await searchJobs({ q: sp.q, mode: sp.mode, department: sp.dept });
  const { jobs } = found;
  const departments = filtered ? (await searchJobs({})).departments : found.departments;
  const active = [sp.mode, sp.dept].filter(Boolean).length;

  return (
    <JobsFrame flush hero>
      <section className="relative isolate text-white">
        <div aria-hidden className="pub-slides"><i /><i /><i /></div>
        <div aria-hidden className="pub-shade" />
        <div className="relative z-10 mx-auto flex max-w-3xl flex-col items-center px-5 pb-12 pt-36 text-center sm:pt-44">
          <Link href="/#how" className="inline-flex items-center gap-1.5 rounded-full border border-white/35 bg-black/30 px-5 py-2 text-[15px] text-white backdrop-blur transition-colors duration-fast hover:bg-white hover:text-[#0d1b2d]">Interview by voice or text, any time<ArrowUpRight size={14} aria-hidden /></Link>
          <h1 className="mt-8 text-[44px] font-semibold leading-[1.05] tracking-[-0.03em] text-white [text-shadow:0_2px_30px_rgb(0_0_0/0.35)] sm:text-[60px]">{site.headline}</h1>
          <p className="mt-5 max-w-[46ch] text-[19px] leading-8 text-white/90">{site.intro}</p>
        </div>

        <form action="/jobs" className="relative z-20 mx-auto max-w-3xl px-5 pb-24">
          <div className="pub-search">
            <div className="relative flex items-center bg-white" style={{ borderRadius: 16 }}>
              <button type="submit" aria-label="Search" className="grid h-16 w-14 shrink-0 place-items-center text-muted hover:text-ink"><Search size={20} aria-hidden /></button>
              <input name="q" defaultValue={sp.q ?? ""} aria-label="Search by role" placeholder="Search by role" className="h-16 min-w-0 flex-1 bg-transparent text-[18px] text-ink outline-none placeholder:text-muted" style={{ borderRadius: 0 }} />
              <span aria-hidden className="h-8 w-px bg-ink/80" />
              <details className="group" open={active > 0}>
                <summary className="flex h-16 cursor-pointer list-none items-center gap-2 px-6 text-[17px] text-ink [&::-webkit-details-marker]:hidden">Filter{active > 0 ? <span className="grid size-5 place-items-center bg-action text-[12px] text-on-action" style={{ borderRadius: 999 }}>{active}</span> : null}<ChevronDown size={16} aria-hidden className="transition-transform duration-fast group-open:rotate-180" /></summary>
                <div className="absolute right-0 top-[72px] z-30 w-full max-w-sm space-y-3 border border-line bg-white p-5 text-left shadow-float sm:w-80" style={{ borderRadius: 16 }}>
                  <label className="block text-[14px] text-muted">Work style<select name="mode" defaultValue={sp.mode ?? ""} className={`${sel} mt-1.5`}><option value="">Any</option>{WORK_MODES.map((m) => <option key={m} value={m}>{MODE[m]}</option>)}</select></label>
                  {departments.length > 0 ? <label className="block text-[14px] text-muted">Team<select name="dept" defaultValue={sp.dept ?? ""} className={`${sel} mt-1.5`}><option value="">All teams</option>{departments.map((d) => <option key={d} value={d}>{d}</option>)}</select></label> : null}
                  <div className="flex items-center gap-3 pt-1"><button type="submit" className="h-11 flex-1 bg-action text-[15px] font-medium text-on-action hover:bg-action-hover">Apply filters</button>{filtered ? <Link href="/jobs" className="text-[14px] text-ink underline underline-offset-4">Clear</Link> : null}</div>
                </div>
              </details>
            </div>
          </div>
        </form>
      </section>

      <section id="roles" aria-label="Open roles" className="mx-auto max-w-[1180px] scroll-mt-6 px-5 pb-10 pt-4">
        <p className="mb-6 text-[15px] text-muted" aria-live="polite">{jobs.length} open role{jobs.length === 1 ? "" : "s"}{filtered ? " match" : ""}</p>
        {jobs.length === 0 ? (
          <p className="border border-line p-12 text-center text-[17px] text-muted">No roles match. Try a different search, or check back soon.</p>
        ) : (
          <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {jobs.map((j) => (
              <li key={j.id}>
                <Link href={`/jobs/${j.id}`} className="group flex h-full min-h-[270px] flex-col border border-line bg-white p-6 transition-shadow duration-base hover:shadow-float" style={{ borderRadius: 20 }}>
                  <span className="text-[15px] text-muted">{date(j.postedAt)}</span>
                  <span className="mt-1.5 block text-[22px] font-medium leading-7 tracking-[-0.01em] text-ink">{j.title}</span>
                  <span className="mt-5 text-[15px] text-muted">Details</span>
                  <span className="mt-2 flex flex-wrap gap-2">
                    {[j.department, MODE[j.workMode] ?? "On-site", j.aiInterview ? "AI interview" : null].flatMap((t) => (t ? [t] : [])).map((t) => <span key={t} className="bg-tint px-3 py-1.5 text-[14px] text-ink" style={{ borderRadius: 8 }}>{t}</span>)}
                  </span>
                  <span className="mt-auto flex items-end justify-between gap-4 pt-8">
                    <span className="text-[15px] text-ink/80">{j.aiInterview ? `Interview ~${interviewMinutes(5)} min` : "Apply with your résumé"}</span>
                    <span className="grid size-11 shrink-0 place-items-center border border-line text-ink transition-colors duration-fast group-hover:border-ink group-hover:bg-ink group-hover:text-white" style={{ borderRadius: 12 }}><ArrowRight size={18} aria-hidden /></span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section id="how" aria-labelledby="how-h" className="mx-auto max-w-[1180px] scroll-mt-6 px-5 py-20">
        <h2 id="how-h" className="text-center text-[36px] font-semibold tracking-[-0.02em] text-ink">How hiring works here</h2>
        <ol className="mt-12 grid gap-10 md:grid-cols-3">
          {STEPS.map((s, i) => (
            <li key={s.title} className="text-center">
              <span className="mx-auto grid size-14 place-items-center bg-tint text-ink" style={{ borderRadius: 16 }}><s.icon size={24} strokeWidth={1.5} aria-hidden /></span>
              <h3 className="mt-5 text-[21px] font-medium text-ink"><span className="mr-2 text-muted">{i + 1}.</span>{s.title}</h3>
              <p className="mx-auto mt-2 max-w-[32ch] text-[16px] leading-7 text-ink/70">{s.text}</p>
            </li>
          ))}
        </ol>
      </section>

      {site.about ? (
        <section id="about" aria-labelledby="about-h" className="mx-auto max-w-3xl scroll-mt-6 px-5 pb-20 text-center">
          <h2 id="about-h" className="text-[36px] font-semibold tracking-[-0.02em] text-ink">About {site.company}</h2>
          <p className="mt-5 whitespace-pre-line text-[19px] leading-8 text-ink/75">{site.about}</p>
        </section>
      ) : null}
      <section aria-label="Apply" className="pub-band -mb-16 mt-4">
        <div className="mx-auto max-w-3xl px-5 py-24 text-center">
          <h2 className="text-[36px] font-semibold leading-[1.1] tracking-[-0.02em] sm:text-[44px]">Find the role that fits you</h2>
          <p className="mx-auto mt-4 max-w-[44ch] text-[18px] leading-7 text-white/85">Create a profile once, apply in a minute, and talk to our AI interviewer whenever suits you. A person makes every decision.</p>
          <div className="mt-8 flex flex-wrap justify-center gap-3"><Link href="#roles" className="inline-flex h-12 items-center rounded-xl bg-white px-7 text-[16px] font-semibold text-[#0d1b2d] transition-colors duration-fast hover:bg-[#0d1b2d] hover:text-white hover:ring-1 hover:ring-white/60">See open roles</Link><Link href="/jobs/sign-up" className="inline-flex h-12 items-center rounded-xl border border-white/60 px-7 text-[16px] font-semibold text-white transition-colors duration-fast hover:bg-white hover:text-[#0d1b2d]">Create account</Link></div>
        </div>
      </section>
    </JobsFrame>
  );
}
