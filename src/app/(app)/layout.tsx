import { PageTransition } from "@/components/layout/PageTransition";
import { redirect } from "next/navigation";
import { Suspense, type ComponentProps } from "react";
import { connection } from "next/server";
import { I18nProvider } from "@/components/i18n/I18nProvider";
import { DemoAvatarsProvider } from "@/components/DemoAvatars";
import { demoSite } from "@/lib/demo-site";
import { AssistantPanel } from "@/components/assistant/AssistantPanel";
import { NotificationBell } from "@/components/layout/NotificationBell";
import { QuickActions } from "@/components/dashboard/QuickActions";
import { DemoBanner } from "@/components/DemoBanner";
import { Sidebar } from "@/components/layout/Sidebar";
import { unreadAnnouncementCount } from "@/server/announcements";
import { getSignedInUser } from "@/server/current-user";
import { unreadMessageCount } from "@/server/messages";
import { unseenFileCount } from "@/server/file-share";
import { projectRequestsCount } from "@/server/projects";
import { salaryWaitingCount } from "@/server/salary";
import { tasksWaitingCount } from "@/server/work-tasks";
import { asLocale } from "@/lib/i18n";
import { can } from "@/lib/roles";
import { roleTheme } from "@/lib/role-entry";
import { getOrganisation, isSetupComplete } from "@/server/org/setup";
import { setupPath, staffEntry } from "@/lib/site-hosts";

// Signed-in shell (design.md 6). Full window: no outer margin, no rounded frame,
// so the app fills the desktop window edge to edge. Before the company is set up,
// every page goes to /setup; without a session, to /.
// Gated on the database (first-run check), so the route is rendered per request.
export const instant = false;

async function SidebarWithBadges({ brand, account, userId }: { brand: { name: string; logoUrl?: string }; account: Omit<ComponentProps<typeof Sidebar>["account"], "unreadAnnouncements" | "unreadMail" | "unseenFiles" | "tasksWaiting" | "projectRequests" | "salaryWaiting">; userId: string }) {
  const [unreadAnnouncements, unreadMail, unseenFiles, tasksWaiting, projectRequests, salaryWaiting] = await Promise.all([
    unreadAnnouncementCount(userId), unreadMessageCount(userId), unseenFileCount(userId), tasksWaitingCount(userId), projectRequestsCount(userId),
    can("salary.manage", account.role) ? salaryWaitingCount(userId) : Promise.resolve(0),
  ]);
  return <Sidebar brand={brand} account={{ ...account, unreadAnnouncements, unreadMail, unseenFiles, tasksWaiting, projectRequests, salaryWaiting }} />;
}

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  await connection();
  const user = await getSignedInUser();
  if (!user) redirect((await isSetupComplete()) ? staffEntry() : setupPath());
  const org = await getOrganisation(user.workspace); // kept for a few seconds, so usually no database wait
  if (!org) redirect("/setup");

  const brand = {
    name: org.name,
    logoUrl: org.logoPath ? "/api/branding/logo" : undefined,
  };
  const locale = asLocale(user.locale);
  const account = { name: user.name, email: user.email, role: user.role, designation: user.employee?.title ?? undefined, demo: user.workspace === "demo" };

  return (
    <I18nProvider locale={locale}>
    <DemoAvatarsProvider demo={demoSite()}>
    <div lang={locale} data-role-theme={roleTheme(user.role)} className="workspace-shell flex h-dvh w-full overflow-hidden">
      {/* Drag strip for the window title bar area (Tauri, macOS overlay). */}
      <div data-tauri-drag-region className="fixed inset-x-0 top-0 z-30 h-7" aria-hidden />
      {/* The badge counts are fetched while the page itself is already rendering, so they never hold the page up. */}
      <Suspense fallback={<div aria-hidden="true" className="hidden w-64 shrink-0 border-r border-sidebar-line/70 bg-sidebar md:block" />}>
        <SidebarWithBadges brand={brand} account={account} userId={user.id} />
      </Suspense>
      <div className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
        <DemoBanner />
        <main className="relative flex-1 overflow-y-auto px-6 pb-28 pt-20 md:px-10 md:pb-24 md:pt-12">
          <PageTransition>
            <div data-page-width className="mx-auto w-full max-w-[1120px]">{children}</div>
          </PageTransition>
        </main>
        <NotificationBell />
        <QuickActions role={user.role} />
        <AssistantPanel role={user.role} name={user.name} />
      </div>
    </div>
    </DemoAvatarsProvider>
    </I18nProvider>
  );
}
