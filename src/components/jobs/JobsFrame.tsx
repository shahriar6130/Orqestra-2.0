// The shell for the public jobs site: Outfit, the Orqestra blue, a floating glass header over a photo hero and a navy footer. Same look as the marketing site.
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

const link = "rounded-lg px-3 py-2 text-[15px] font-medium text-white/90 transition-colors duration-fast hover:bg-white hover:text-[#0d1b2d]";

export async function JobsFrame({ children, wide = false, medium = false, closed = false, flush = false, hero = false }: { children: ReactNode; wide?: boolean; medium?: boolean; closed?: boolean; flush?: boolean; hero?: boolean }) {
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
      <DemoBanner />
      <header className={`${hero ? "absolute inset-x-0 top-0" : "relative"} z-30 px-4 ${demoSite() ? "pt-14" : "pt-4"}`}>
        <div className="mx-auto flex max-w-[1180px] items-center justify-between gap-4 rounded-2xl border border-white/25 bg-[#0d1b2d]/80 px-4 py-2.5 text-white shadow-float backdrop-blur-xl md:px-6">
          <Link href="/jobs" className="flex min-w-0 items-center gap-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={org?.logoPath ? "/api/branding/logo" : "/brand-mark.png"} alt="" width={34} height={34} className="size-[34px] object-contain" />
            <span className="max-w-[46vw] truncate text-[22px] font-semibold leading-none tracking-[-0.02em] md:max-w-none">{name}</span>
            {demoSite() ? <span className="hidden rounded-md bg-white sm:inline-block px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[#0d1b2d]">Demo</span> : null}
          </Link>
          {closed ? <span /> : (
            <>
              <nav aria-label="Jobs" className="hidden items-center gap-1 md:flex">{nav}</nav>
              <div className="flex items-center gap-2">
                {me ? (
                  <form action={signOutAction} className="flex items-center gap-3"><span className="hidden max-w-[140px] truncate text-[15px] text-white/80 sm:inline">{me.name.split(" ")[0]}</span><button type="submit" className={link}>Sign out</button></form>
                ) : (
                  <><Link href="/jobs/sign-in" className={`${link} hidden sm:inline-flex`}>Login</Link><Link href="/jobs/sign-up" className="inline-flex h-10 items-center whitespace-nowrap rounded-lg bg-white px-4 sm:px-5 text-[15px] font-semibold text-[#0d1b2d] transition-colors duration-fast hover:bg-[#0d1b2d] hover:text-white hover:ring-1 hover:ring-white/60">Get started</Link></>
                )}
                <details className="group relative md:hidden">
                  <summary aria-label="Menu" className="grid size-10 cursor-pointer list-none place-items-center rounded-lg border border-white/30 [&::-webkit-details-marker]:hidden"><Menu size={18} aria-hidden /></summary>
                  <nav aria-label="Jobs" className="absolute right-0 top-12 z-40 flex w-56 flex-col gap-1 rounded-2xl border border-white/20 bg-[#0d1b2d] p-3 shadow-float">{nav}</nav>
                </details>
              </div>
            </>
          )}
        </div>
      </header>

      {flush ? <main className="relative z-10">{children}</main> : <main className={`relative z-10 mx-auto px-5 pb-16 pt-6 ${wide ? "max-w-6xl" : medium ? "max-w-3xl" : "max-w-xl"}`}>{children}</main>}

      <footer className="relative mt-16 overflow-hidden bg-[#0d1b2d] text-white">
        <div className="relative z-10 mx-auto grid max-w-[1180px] gap-12 px-6 pb-8 pt-14 md:grid-cols-[1.2fr_1fr_1fr_1fr] md:px-8">
          <p className="flex items-center gap-2.5 text-[24px] font-semibold leading-none tracking-[-0.02em]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={org?.logoPath ? "/api/branding/logo" : "/brand-mark.png"} alt="" width={34} height={34} className="size-[34px] object-contain" />{name}</p>
          <div><p className="text-[14px] text-white/60">For talent</p><ul className="mt-4 space-y-3.5 text-[16px] font-medium"><li><Link href="/jobs" className="hover:underline">Opportunities</Link></li><li><Link href="/#how" className="hover:underline">How it works</Link></li><li><Link href="/jobs/sign-in" className="hover:underline">Login</Link></li><li><Link href="/jobs/sign-up" className="hover:underline">Create account</Link></li></ul></div>
          <div><p className="text-[14px] text-white/60">Company</p><ul className="mt-4 space-y-3.5 text-[16px] font-medium">{site.about ? <li><Link href="/#about" className="hover:underline">About us</Link></li> : null}{site.contact ? <li><a href={`mailto:${site.contact}`} className="hover:underline">{site.contact}</a></li> : null}<li><Link href={staffEntry()} className="hover:underline">Team sign-in</Link></li></ul></div>
          <div><p className="text-[14px] text-white/60">Your data</p><p className="mt-4 text-[15px] leading-6 text-white/80">Answers and documents are used only for hiring, and you can ask us to remove them any time. Voice interviews run in your browser; recordings are never uploaded.</p></div>
        </div>
        <div className="relative z-10 mx-auto max-w-[1180px] border-t border-white/15 px-6 py-6 text-[14px] text-white/60 md:px-8">© {new Date().getFullYear()} {name}{demoSite() ? ". This is a demo site. The people, jobs and company are made up." : ""}</div>
        <div aria-hidden className="pub-mark relative z-0 -mb-[0.12em] mt-6 h-[0.62em] overflow-hidden text-[clamp(90px,21vw,300px)]"><span className="block translate-y-[-0.02em]">{name.toLowerCase()}</span></div>
      </footer>
    </div>
  );
}
