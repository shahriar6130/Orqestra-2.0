import { redirect } from "next/navigation";
import { connection } from "next/server";
import { LogOut } from "lucide-react";
import Link from "next/link";
import { BrandPanel } from "@/components/auth/BrandPanel";
import { DemoRoleButtons } from "@/components/auth/DemoButton";
import { RoleEntryLinks } from "@/components/auth/RoleEntryLinks";
import { homeForRole } from "@/lib/roles";
import { leaveCompany } from "@/app/session-actions";
import { isLocalSetup } from "@/server/office-bootstrap";
import { getSignedInUser } from "@/server/current-user";
import { getOrganisation } from "@/server/org/setup";
import { demoEnabled } from "@/server/workspace";

export const instant = false;

export default async function Home({ searchParams }: { searchParams: Promise<{ demo?: string; error?: string; reference?: string }> }) {
  await connection();
  const { demo, error, reference } = await searchParams;
  const safeReference = typeof reference === "string" && /^LB-[a-f0-9-]{12,40}$/i.test(reference) ? reference : null;
  const user = await getSignedInUser();
  if (user?.workspace === "demo") redirect(homeForRole(user.role));
  const local = await isLocalSetup();
  const org = await getOrganisation("real");
  if (!org) redirect("/setup");

  return (
    <main className="relative flex min-h-dvh flex-col bg-surface md:grid md:grid-cols-[minmax(320px,42%)_1fr]">
      <div data-tauri-drag-region className="fixed inset-x-0 top-0 z-30 h-8" aria-hidden />
      <BrandPanel />
      <section aria-labelledby="role-heading" className="flex min-h-dvh flex-1 flex-col items-center px-6 py-10 md:px-10 md:py-14">
        {/* Top: the company. */}
        <div className="flex items-center gap-3">
          {org.logoPath ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src="/api/branding/logo" alt="" className="size-11 shrink-0 border border-line bg-white object-contain p-1" />
          ) : (
            <span aria-hidden className="grid size-11 shrink-0 place-items-center bg-brand-strong font-display text-[20px] text-white">{org.name.charAt(0).toUpperCase()}</span>
          )}
          <span className="min-w-0 truncate text-[17px] font-medium text-ink">{org.name}</span>
        </div>

        {/* Middle: choose a role. */}
        <div className="my-auto w-full max-w-[520px] py-14">
          <h1 id="role-heading" className="mb-12 font-display text-[34px] font-normal leading-tight tracking-normal text-ink md:text-[40px]">
            Choose a role
          </h1>
          <RoleEntryLinks />
          {error === "sso" ? (
            <p role="alert" className="mt-6 text-[13px] text-danger">
              Single sign-on did not work. Choose your role and try again.
              {safeReference ? ` Reference: ${safeReference}` : ""}
            </p>
          ) : null}
          {user ? (
            <Link href={homeForRole(user.role)} className="mt-12 inline-flex h-11 items-center bg-action px-5 text-[15px] font-medium text-on-action hover:bg-action-hover">
              Continue to workspace
            </Link>
          ) : demoEnabled() ? (
            <div className="mt-12"><DemoRoleButtons /></div>
          ) : null}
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
