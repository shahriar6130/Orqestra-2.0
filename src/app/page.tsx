import { setupPath } from "@/lib/site-hosts";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { LogOut } from "lucide-react";
import { BrandPanel } from "@/components/auth/BrandPanel";
import { CompanyHeader } from "@/components/auth/CompanyHeader";
import { DemoRoleButtons } from "@/components/auth/DemoButton";
import { RoleEntryLinks } from "@/components/auth/RoleEntryLinks";
import { homeForRole } from "@/lib/roles";
import { leaveCompany } from "@/app/session-actions";
import { isLocalSetup } from "@/server/office-bootstrap";
import { getSignedInUser } from "@/server/current-user";
import { getOrganisation } from "@/server/org/setup";
import { demoSite } from "@/lib/demo-site";
import { demoEnabled } from "@/server/workspace";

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
      <section aria-labelledby="role-heading" className="flex min-h-0 flex-1 flex-col items-center px-6 py-10 md:px-10 md:py-14">
        {/* Top: the company, name under its logo. */}
        <CompanyHeader name={org.name} hasLogo={Boolean(org.logoPath)} />

        {/* Middle: choose a role. */}
        <div className="my-auto w-full max-w-[440px] py-8">
          <h1 id="role-heading" className="mb-7 text-center text-[30px] leading-tight text-ink md:text-[34px]">
            Choose a role
          </h1>
          <RoleEntryLinks />
          {error === "sso" ? (
            <p role="alert" className="mt-6 text-[13px] text-danger">
              Single sign-on did not work. Choose your role and try again.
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

        {/* Bottom: leave the company. */}
        {local ? (
          <form action={leaveCompany}>
            <button type="submit" title={`Disconnect this computer from ${org.name}. Nothing is deleted.`} className="inline-flex min-h-11 items-center gap-2 text-[14px] text-muted underline-offset-4 hover:text-ink hover:underline"><LogOut size={15} aria-hidden />Log out from {org.name}</button>
          </form>
        ) : <span aria-hidden className="min-h-11" />}
      </section>
    </main>
  );
}
