// The shell for the public jobs site: white, Outfit, a quiet header and a roomy footer. Independent of the office look.
import { Menu } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { signOutAction } from "@/app/(public)/jobs/actions";
import { DemoBanner } from "@/components/DemoBanner";
import { demoSite } from "@/lib/demo-site";
import { staffEntry } from "@/lib/site-hosts";
import { getCandidate } from "@/server/hiring/candidate-auth";
import { getOrganisation } from "@/server/org/setup";
import { getWebsite } from "@/server/org/website";

const link = "text-[15px] font-medium text-ink/90 transition-colors duration-fast hover:text-ink";

export async function JobsFrame({ children, wide = false, medium = false, closed = false, flush = false }: { children: ReactNode; wide?: boolean; medium?: boolean; closed?: boolean; flush?: boolean }) {
  const [org, me, site] = await Promise.all([getOrganisation(), getCandidate(), getWebsite()]);
  const name = org?.name ?? "Orqestra";
  const nav = (
    <>
      <Link href="/jobs" className={link}>Opportunities</Link>
      <Link href="/#how" className={link}>How it works</Link>
      {me ? <Link href="/jobs/me" className={link}>My applications</Link> : <Link href="/jobs/sign-up" className={link}>Create account</Link>}
    </>
  );
  return (
    <div className="pub relative min-h-dvh overflow-x-clip bg-white">
      <div aria-hidden className="jobs-wash" />
      <DemoBanner other={{ href: staffEntry(), label: "Open the office side" }} />
      <header className="relative z-30 mx-auto grid max-w-[1440px] grid-cols-[1fr_auto_1fr] items-start px-6 py-6 md:px-8">
        {closed ? <span /> : (
          <>
            <nav aria-label="Jobs" className="hidden flex-col gap-1.5 md:flex">{nav}</nav>
            <details className="group relative md:hidden">
              <summary aria-label="Menu" className="grid size-10 cursor-pointer list-none place-items-center border border-line bg-white/80 backdrop-blur [&::-webkit-details-marker]:hidden"><Menu size={18} aria-hidden /></summary>
              <nav aria-label="Jobs" className="absolute left-0 top-12 z-40 flex w-56 flex-col gap-3 border border-line bg-white p-5 shadow-float">{nav}</nav>
            </details>
          </>
        )}
        <Link href="/jobs" className="flex items-center justify-center gap-2.5 justify-self-center">
          {org?.logoPath ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src="/api/branding/logo" alt="" width={30} height={30} className="size-[30px] object-contain" />
          ) : null}
          <span className="max-w-[46vw] truncate text-[26px] font-bold leading-none tracking-[-0.03em] text-ink md:max-w-none">{name}.</span>
          {demoSite() ? <span className="bg-[#121212] px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-white" style={{ borderRadius: 6 }}>Demo</span> : null}
        </Link>
        {closed ? <span /> : (
          <div className="flex items-center justify-end gap-2 justify-self-end">
            {me ? (
              <form action={signOutAction} className="flex items-center gap-4"><span className="hidden max-w-[140px] truncate text-[15px] text-muted sm:inline">{me.name.split(" ")[0]}</span><button type="submit" className={link}>Sign out</button></form>
            ) : (
              <><Link href="/jobs/sign-in" className={link}>Login</Link><Link href="/jobs/sign-up" className="ml-2 hidden h-10 items-center bg-action px-5 text-[15px] font-medium text-on-action transition-colors duration-fast hover:bg-action-hover sm:inline-flex">Get started</Link></>
            )}
          </div>
        )}
      </header>

      {flush ? <main className="relative z-10">{children}</main> : <main className={`relative z-10 mx-auto px-5 pb-16 pt-6 ${wide ? "max-w-6xl" : medium ? "max-w-3xl" : "max-w-xl"}`}>{children}</main>}

      <footer className="relative mt-16 overflow-hidden border-t border-line bg-gradient-to-b from-white to-[#f1f1fa]">
        <div className="relative z-10 mx-auto grid max-w-[1440px] gap-12 px-6 pb-8 pt-14 md:grid-cols-[1.2fr_1fr_1fr_1fr] md:px-8">
          <p className="text-[26px] font-bold leading-none tracking-[-0.03em] text-ink">{name}.</p>
          <div><p className="text-[14px] text-muted">For talent</p><ul className="mt-4 space-y-3.5 text-[16px] font-medium text-ink"><li><Link href="/jobs">Opportunities</Link></li><li><Link href="/#how">How it works</Link></li><li><Link href="/jobs/sign-in">Login</Link></li><li><Link href="/jobs/sign-up">Create account</Link></li></ul></div>
          <div><p className="text-[14px] text-muted">Company</p><ul className="mt-4 space-y-3.5 text-[16px] font-medium text-ink">{site.about ? <li><Link href="/#about">About us</Link></li> : null}{site.contact ? <li><a href={`mailto:${site.contact}`}>{site.contact}</a></li> : null}<li><Link href={staffEntry()}>Team sign-in</Link></li></ul></div>
          <div><p className="text-[14px] text-muted">Your data</p><p className="mt-4 text-[15px] leading-6 text-ink/80">Answers and documents are used only for hiring, and you can ask us to remove them any time. Voice interviews run in your browser; recordings are never uploaded.</p></div>
        </div>
        <div className="relative z-10 mx-auto max-w-[1440px] border-t border-line px-6 py-6 text-[14px] text-muted md:px-8">© {new Date().getFullYear()} {name}{demoSite() ? ". This is a demo site. The people, jobs and company are made up." : ""}</div>
        <div aria-hidden className="pub-mark relative z-0 -mb-[0.12em] mt-6 h-[0.62em] overflow-hidden text-[clamp(90px,21vw,300px)]"><span className="block translate-y-[-0.02em]">{name.toLowerCase()}</span></div>
      </footer>
    </div>
  );
}
