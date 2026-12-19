import Link from "next/link";
import { ArrowLeft, ArrowRight, LogOut } from "lucide-react";
import { signOut } from "@/app/session-actions";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { BrandPanel, headlineSize } from "@/components/auth/BrandPanel";
import { CompanyHeader } from "@/components/auth/CompanyHeader";
import { SignInForm } from "@/components/auth/SignInForm";
import { ROLE_ENTRY } from "@/lib/role-entry";
import { homeForRole, type RoleName } from "@/lib/roles";
import { getSignedInUser } from "@/server/current-user";
import { oidcButtonLabel, oidcEnabled } from "@/server/oidc";
import { getOrganisation } from "@/server/org/setup";
import { staffEntry } from "@/lib/site-hosts";

// Role-specific sign-in entrance (/super-admin, /admin, /employee).
// Gated on the database (first-run check), so the route is rendered per request.
export type SignInParams = { demo?: string; error?: string; reference?: string; setup?: string };

export async function SignInScreen({ searchParams, role }: { searchParams: Promise<SignInParams>; role: RoleName }) {
  await connection();
  const { demo, error, reference, setup } = await searchParams;
  const safeReference = typeof reference === "string" && /^LB-[a-f0-9-]{12,40}$/i.test(reference) ? reference : null;
  const user = await getSignedInUser();
  const org = await getOrganisation(user?.workspace ?? "real");
  if (!org) redirect(demo === "unavailable" ? "/setup?demo=unavailable" : "/setup");
  const entry = ROLE_ENTRY[role];
  const formLeft = entry.signInSide === "left";

  return (
    <main
      data-role-theme={role === "SUPER_ADMIN" ? "super-admin" : undefined}
      className={`relative flex min-h-dvh flex-col bg-surface md:grid ${formLeft ? "md:grid-cols-[1fr_minmax(360px,46%)]" : "md:grid-cols-[minmax(360px,46%)_1fr]"}`}
    >
      <div data-tauri-drag-region className="fixed inset-x-0 top-0 z-30 h-8" aria-hidden />

      <BrandPanel side={formLeft ? "right" : "left"} className={formLeft ? "md:order-2" : undefined}>
        <h2 className={`font-display font-normal tracking-normal ${headlineSize("Welcome back")}`}>
          Welcome
          <br />
          back
        </h2>
      </BrandPanel>

      <section className={`flex flex-1 items-center justify-center px-6 py-14 md:px-16 ${formLeft ? "md:order-1" : ""}`}>
        <div className="rise w-full max-w-[400px]">
          <CompanyHeader name={org.name} hasLogo={Boolean(org.logoPath)} className="mb-10" />
          <Link href={staffEntry()} aria-label="Back to role chooser" className="mb-4 inline-grid size-11 place-items-center rounded-control text-ink hover:bg-tint focus-visible:outline-2 focus-visible:outline-brand">
            <ArrowLeft size={22} strokeWidth={1.75} aria-hidden />
          </Link>
          <h1 className="font-display text-[34px] font-normal leading-tight tracking-normal text-ink md:text-[38px]">{user ? "You’re signed in" : `${entry.label} sign in`}</h1>

          {user ? <div className="mt-7">
            <div className="flex items-center gap-3 rounded-xl bg-tint p-4">
              <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-full bg-surface text-[17px] font-bold text-brand-strong">{user.name.trim().charAt(0).toUpperCase()}</span>
              <div className="min-w-0">
                <p className="break-words text-[16px] font-bold leading-6 text-ink">{user.name}</p>
                <p className="break-all text-[14px] leading-5 text-muted">{user.email}</p>
                <p className="mt-1 text-[14px] font-bold leading-5 text-brand-strong">{ROLE_ENTRY[user.role].label}</p>
              </div>
            </div>
            {role !== user.role ? <p className="mt-4 text-sm text-muted">Log out to use a different account.</p> : null}
            <Link href={homeForRole(user.role)} className="mt-4 flex min-h-12 items-center justify-center gap-2 rounded-control bg-action px-4 text-[16px] font-semibold text-on-action transition-colors hover:bg-action-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">Continue to workspace <ArrowRight size={17} aria-hidden /></Link>
            <form action={signOut} className="mt-2"><button type="submit" className="flex min-h-11 w-full items-center justify-center gap-2 rounded-control text-[15px] font-semibold text-ink hover:bg-tint focus-visible:outline-2 focus-visible:outline-brand"><LogOut size={17} aria-hidden /> Log out</button></form>
          </div> : <>
          {role === "SUPER_ADMIN" && (setup === "done" || setup === "complete") ? (
            <p role="status" className="mt-4 rounded-control bg-tint px-4 py-3 text-[14px] text-ink">
              {setup === "done" ? "Your company was created. Sign in to continue." : "This company is already set up. Sign in to continue."}
            </p>
          ) : null}
          <div className="mt-8">
            <SignInForm role={role} />
          </div>

          {error === "sso" ? (
            <p role="alert" className="mt-4 text-[13px] text-danger">
              Single sign-on did not work. Use your password, or ask an admin to check that your email matches your account.
              {safeReference ? ` Reference: ${safeReference}` : ""}
            </p>
          ) : null}
          {oidcEnabled() ? (
            <a
              href={`/api/auth/oidc/start?role=${role}`}
              className="mt-4 inline-flex h-12 w-full items-center justify-center rounded-control border border-line bg-surface text-[15px] font-medium text-ink transition-colors duration-fast ease-standard hover:bg-tint"
            >
              {oidcButtonLabel()}
            </a>
          ) : null}
          </>}
        </div>
      </section>
    </main>
  );
}
