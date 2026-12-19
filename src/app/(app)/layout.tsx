import { PageTransition } from "@/components/layout/PageTransition";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { I18nProvider } from "@/components/i18n/I18nProvider";
import { QuickActions } from "@/components/dashboard/QuickActions";
import { DemoBanner } from "@/components/DemoBanner";
import { Sidebar } from "@/components/layout/Sidebar";
import { unreadAnnouncementCount } from "@/server/announcements";
import { getSignedInUser } from "@/server/current-user";
import { unreadMailCount } from "@/server/mailbox";
import { unseenFileCount } from "@/server/file-share";
import { tasksWaitingCount } from "@/server/work-tasks";
import { asLocale } from "@/lib/i18n";
import { roleTheme } from "@/lib/role-entry";
import { getOrganisation, isSetupComplete } from "@/server/org/setup";
import { setupPath, staffEntry } from "@/lib/site-hosts";

// Signed-in shell (design.md 6). Full window: no outer margin, no rounded frame,
// so the app fills the desktop window edge to edge. Before the company is set up,
// every page goes to /setup; without a session, to /.
// Gated on the database (first-run check), so the route is rendered per request.
export const instant = false;

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  await connection();
  const user = await getSignedInUser();
  if (!user) redirect((await isSetupComplete()) ? staffEntry() : setupPath());
  const org = await getOrganisation(user.workspace);
  if (!org) redirect("/setup");

  const brand = {
    name: org.name,
    logoUrl: org.logoPath ? "/api/branding/logo" : undefined,
  };

  const locale = asLocale(user.locale);
  const [unreadAnnouncements, unreadMail, unseenFiles, tasksWaiting] = await Promise.all([unreadAnnouncementCount(user.id), unreadMailCount(user.id), unseenFileCount(user.id), tasksWaitingCount(user.id)]);

  return (
    <I18nProvider locale={locale}>
    <div lang={locale} data-role-theme={roleTheme(user.role)} data-no-swap className="workspace-shell flex h-dvh w-full overflow-hidden">
      {/* Drag strip for the window title bar area (Tauri, macOS overlay). */}
      <div data-tauri-drag-region className="fixed inset-x-0 top-0 z-30 h-7" aria-hidden />
      <Sidebar brand={brand} account={{ name: user.name, email: user.email, role: user.role, designation: user.employee?.title, demo: user.workspace === "demo", unreadAnnouncements, unreadMail, unseenFiles, tasksWaiting }} />
      <div className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
        <DemoBanner other={{ href: "/jobs", label: "See the public jobs site" }} />
        <main className="relative flex-1 overflow-y-auto px-6 pb-28 pt-20 md:px-10 md:pb-12 md:pt-12">
          <PageTransition>
            <div data-page-width className="mx-auto w-full max-w-[1120px]">{children}</div>
          </PageTransition>
        </main>
        <QuickActions role={user.role} />
      </div>
    </div>
    </I18nProvider>
  );
}
