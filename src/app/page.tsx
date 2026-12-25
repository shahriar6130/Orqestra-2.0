import { setupPath } from "@/lib/site-hosts";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import Link from "next/link";
import { ArrowRight, LogOut } from "lucide-react";
import { BrandPanel } from "@/components/auth/BrandPanel";
import { CompanyHeader } from "@/components/auth/CompanyHeader";
import { DemoRoleButtons } from "@/components/auth/DemoButton";
import { SignInForm } from "@/components/auth/SignInForm";
import { homeForRole } from "@/lib/roles";
import { leaveCompany, signOut } from "@/app/session-actions";
import { isLocalSetup } from "@/server/office-bootstrap";
import { getSignedInUser } from "@/server/current-user";
import { getOrganisation } from "@/server/org/setup";
import { demoSite } from "@/lib/demo-site";
import { demoEnabled } from "@/server/workspace";
import { oidcButtonLabel, oidcEnabled } from "@/server/oidc";

export const instant = false;

export default async function Home({ searchParams }: { searchParams: Promise<{ demo?: string; error?: string; reference?: string }> }) {
  await connection();
  const { demo, error, reference } = await searchParams;
  const safeReference = typeof reference === "string" && /^LB-[a-f0-9-]{12,40}$/i.test(reference) ? reference : null;
  const user = await getSignedInUser();
  if (user?.workspace === "demo") redirect(homeForRole(user.role));
  // The public demo has no real sign-in: the office door signs the visitor straight in. DemoBanner switches role.
  if (!user && demoSite() && demo !== "unavailable") redirect("/api/demo/enter?as=SUPER_ADMIN");
  if (user && demoSite()) redirect(homeForRole(user.role));
  const local = await isLocalSetup();
  const org = await getOrganisation("real");
  if (!org) redirect(setupPath());

  return (
    <main className="office-entry relative flex min-h-dvh flex-col md:grid md:grid-cols-[minmax(320px,42%)_1fr]">
      <div data-tauri-drag-region className="fixed inset-x-0 top-0 z-30 h-8" aria-hidden />
      <BrandPanel compact>
        <p className="hidden font-display text-[clamp(34px,4vw,58px)] font-medium leading-[1.05] tracking-tight md:block">Welcome<br />to work.</p>
      </BrandPanel>
      <section aria-labelledby="signin-heading" className="flex min-h-0 flex-1 flex-col items-center px-6 py-10 md:px-10 md:py-14">
        {/* Top: the company, name under its logo. */}
        <CompanyHeader name={org.name} hasLogo={Boolean(org.logoPath)} />

        <div className="my-auto w-full max-w-[400px] py-8">
          <h1 id="signin-heading" className="font-display text-[34px] leading-tight text-ink">{user ? "You’re signed in" : "Welcome back"}</h1>
          {user ? <div className="mt-6 space-y-4">
            <p className="break-words text-[15px] text-muted">Signed in as <span className="font-semibold text-ink">{user.name}</span> · {user.email}</p>
            <Link href={homeForRole(user.role)} className="flex min-h-12 items-center justify-center gap-2 rounded-control bg-action px-4 text-[15px] font-medium text-on-action hover:bg-action-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">Continue to workspace <ArrowRight size={17} aria-hidden /></Link>
          </div> : <>
            <p className="mt-2 text-[15px] text-muted">Sign in to your workspace.</p>
            <div className="mt-7"><SignInForm /></div>
            {oidcEnabled() ? <a href="/api/auth/oidc/start" className="mt-4 flex min-h-12 items-center justify-center rounded-control border border-line bg-surface px-4 text-[15px] font-medium text-ink hover:bg-tint focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">{oidcButtonLabel()}</a> : null}
            <p className="mt-7 border-t border-line pt-5 text-[14px] leading-6 text-muted">Joining a company? Ask your admin for an invite.</p>
          </>}
          {error === "sso" ? (
            <p role="alert" className="mt-6 text-[13px] text-danger">
              Single sign-on did not work. Try again or use your password.
              {safeReference ? ` Reference: ${safeReference}` : ""}
            </p>
          ) : null}
          {!user && (demoEnabled() || demoSite()) ? <div className="mt-12"><DemoRoleButtons /></div> : null}
          {demo === "unavailable" ? (
            <p role="alert" className="mt-6 text-[13px] text-danger">
              The demo company is not set up on this computer. Run <code className="font-mono">npm run demo:setup</code> once, then try again.
            </p>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-x-6">
          {user ? <form action={signOut}><button type="submit" className="inline-flex min-h-11 items-center gap-2 text-[14px] text-muted underline-offset-4 hover:text-ink hover:underline"><LogOut size={15} aria-hidden />Log out</button></form> : null}
          {local ? <form action={leaveCompany}><button type="submit" className="inline-flex min-h-11 items-center gap-2 text-[14px] text-muted underline-offset-4 hover:text-ink hover:underline">Switch company</button></form> : null}
        </div>
      </section>
    </main>
  );
}
