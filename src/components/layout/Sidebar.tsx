"use client";
// Role-aware navigation. Owner: Person A.
import { Building2, FileBarChart, ClipboardList, ShieldCheck, Bot, Megaphone, Briefcase, Workflow, CalendarDays, ChevronLeft, ChevronRight, X, DoorOpen, FolderOpen, MessageSquare, LayoutDashboard, Menu, Settings, Clock, UserRound, Users, ContactRound, FolderKanban, Sparkles, Wallet } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, type ComponentType } from "react";
import { ActiveMarker } from "@/components/layout/ActiveMarker";
import { AccountMenu, type SidebarAccount } from "@/components/dashboard/AccountMenu";
import { useT } from "@/components/i18n/I18nProvider";
import { canSee, type RoleName } from "@/lib/roles";
import { useHydrated } from "@/lib/use-hydrated";

type IconType = ComponentType<{ size?: number; strokeWidth?: number; className?: string; "aria-hidden"?: boolean }>;
type Item = { key: string; href: string; section: Parameters<typeof canSee>[0]; icon: IconType; exact?: boolean; relatedPath?: string; hideFor?: RoleName[] };
type Group = { label: string; items: Item[] };

const GROUPS: Group[] = [
  {
    label: "people",
    items: [
      { key: "dashboard", href: "/dashboard", section: "dashboard", icon: LayoutDashboard },
      { key: "departments", href: "/departments", section: "departments", icon: Building2 },
      { key: "employees", href: "/employees", section: "employees", icon: Users },
      { key: "team_attendance", href: "/attendance", section: "team_attendance", icon: Clock },
      { key: "team_leave", href: "/leave/team", section: "team_leave", icon: CalendarDays },
      { key: "exit", href: "/exit", section: "exit", icon: DoorOpen },
      { key: "hiring", href: "/hiring", section: "hiring", icon: Briefcase },
      { key: "audience", href: "/work/audience", section: "hiring", icon: ContactRound },
      { key: "pipeline", href: "/pipeline", section: "hiring", icon: Workflow },
      { key: "task_monitor", href: "/tasks", section: "task_monitor", icon: ClipboardList },
      { key: "projects", href: "/projects", section: "projects", icon: FolderKanban },
      { key: "salary", href: "/salary", section: "salary", icon: Wallet },
      { key: "reports", href: "/reports", section: "reports", icon: FileBarChart },
    ],
  },
  {
    label: "workspace",
    items: [
      { key: "inbox", href: "/inbox", section: "inbox", icon: MessageSquare },
      { key: "files", href: "/files", section: "files", icon: FolderOpen },
      { key: "announcements", href: "/announcements", section: "announcements", icon: Megaphone },
      { key: "assistant", href: "/assistant", section: "assistant", icon: Sparkles },
      { key: "settings", href: "/settings", section: "settings", icon: Settings },
      // Issues #20 and #51: Super Admin and HR Admin run the company and have no personal portal link.
      { key: "employee_portal", href: "/portal", section: "portal", icon: UserRound, hideFor: ["SUPER_ADMIN", "ADMIN"] },
    ],
  },
  { label: "platform", items: [
    { key: "agents", href: "/agents", section: "agents", icon: Bot },
    // Issue #43: the audit log and the logbook are one Logbook (Activity and System views).
    { key: "audit", href: "/logbook", section: "audit", icon: ShieldCheck },
  ] },
];

const EMPLOYEE_GROUPS: Group[] = [
  {
    label: "my_work",
    items: [
      { key: "overview", href: "/portal", section: "portal", icon: LayoutDashboard, exact: true },
      { key: "tasks", href: "/portal/tasks", section: "portal", icon: ClipboardList, relatedPath: "/exit" },
      { key: "projects", href: "/projects", section: "projects", icon: FolderKanban },
      { key: "salary", href: "/salary", section: "salary", icon: Wallet },
      { key: "inbox", href: "/inbox", section: "inbox", icon: MessageSquare },
      { key: "files", href: "/files", section: "files", icon: FolderOpen },
      { key: "announcements", href: "/announcements", section: "announcements", icon: Megaphone },
      { key: "assistant", href: "/assistant", section: "assistant", icon: Sparkles },
    ],
  },
  {
    label: "time_leave",
    items: [
      { key: "attendance", href: "/portal/attendance", section: "attendance", icon: Clock },
      { key: "leave", href: "/portal/leave", section: "leave", icon: CalendarDays },
    ],
  },
];

/** The menu entry a path belongs to (longest matching link), so a loading screen can show the page's real title at once. */
export function navKeyFor(pathname: string): string | null {
  let best: { key: string; len: number } | null = null;
  for (const g of [...GROUPS, ...EMPLOYEE_GROUPS]) for (const i of g.items) {
    if ((pathname === i.href || pathname.startsWith(`${i.href}/`)) && (!best || i.href.length > best.len)) best = { key: i.key, len: i.href.length };
  }
  return best?.key ?? null;
}

const MANAGEMENT_GROUP: Group = {
  label: "management",
  items: [{ key: "management_dashboard", href: "/dashboard", section: "dashboard", icon: LayoutDashboard }],
};

const STORAGE_KEY = "orqestra.sidebar.collapsed";
const storeListeners = new Set<() => void>();

// The saved state lives in localStorage and is read through useSyncExternalStore,
// so the server render (always expanded) and the first client render match.
function subscribeCollapsed(onChange: () => void) {
  storeListeners.add(onChange);
  window.addEventListener("storage", onChange);
  return () => {
    storeListeners.delete(onChange);
    window.removeEventListener("storage", onChange);
  };
}
const readCollapsed = () => localStorage.getItem(STORAGE_KEY) === "1";
const readCollapsedOnServer = () => false;
function writeCollapsed(value: boolean) {
  localStorage.setItem(STORAGE_KEY, value ? "1" : "0");
  storeListeners.forEach((l) => l());
}

export function Sidebar({ account, brand }: { account: SidebarAccount; brand: { name: string; logoUrl?: string } }) {
  const { role } = account;
  const t = useT();
  const pathname = usePathname();
  const storedCollapsed = useSyncExternalStore(subscribeCollapsed, readCollapsed, readCollapsedOnServer);
  const toggle = () => writeCollapsed(!readCollapsed());
  // The toggle only works once React has attached its click handler (an early click would be lost).
  const hydrated = useHydrated();
  const [drawerOpen, setDrawerOpen] = useState(false);
  // The clicked item lights up at once; it stays "pending" only until the path actually changes.
  const [clicked, setClicked] = useState<{ key: string; from: string } | null>(null);
  const pendingKey = clicked && clicked.from === pathname ? clicked.key : null;
  const drawer = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = drawer.current;
    if (!dialog) return;
    if (drawerOpen && !dialog.open) dialog.showModal();
    if (!drawerOpen && dialog.open) dialog.close();
  }, [drawerOpen]);

  useEffect(() => {
    const wide = window.matchMedia("(min-width: 720px)");
    function onResize() { if (wide.matches) setDrawerOpen(false); }
    function onKey(e: KeyboardEvent) {
      if (wide.matches && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "b") {
        e.preventDefault();
        writeCollapsed(!readCollapsed());
      }
    }
    window.addEventListener("keydown", onKey);
    wide.addEventListener("change", onResize);
    return () => { window.removeEventListener("keydown", onKey); wide.removeEventListener("change", onResize); };
  }, []);

  const inEmployeePortal = role === "EMPLOYEE" || pathname === "/portal" || pathname.startsWith("/portal/");
  const groups = inEmployeePortal
    ? role === "EMPLOYEE" ? EMPLOYEE_GROUPS : [...EMPLOYEE_GROUPS, MANAGEMENT_GROUP]
    : GROUPS;
  const visibleGroups = groups.map((g) => ({
    ...g,
    title: t(`nav.group.${g.label}`),
    items: g.items.filter((i) => canSee(i.section, role) && !i.hideFor?.includes(role)),
  })).filter((g) => g.items.length > 0);

  const activeItem = visibleGroups.flatMap((group) => group.items)
    .filter((item) => pathname === item.href || (!item.exact && pathname.startsWith(`${item.href}/`)) ||
      (item.relatedPath && (pathname === item.relatedPath || pathname.startsWith(`${item.relatedPath}/`))))
    .sort((a, b) => b.href.length - a.href.length)[0];
  const label = storedCollapsed ? t("sidebar.expand") : t("sidebar.collapse");
  const ToggleIcon = storedCollapsed ? ChevronRight : ChevronLeft;

  const render = (collapsed: boolean, docked: boolean) => (
    <nav aria-label="Main" className="flex h-full flex-col text-sidebar-text">
      <div aria-hidden className={docked ? "h-[38px] shrink-0" : "h-6 shrink-0"} />
      <div data-sidebar-brand className={`flex shrink-0 items-center pb-5 ${collapsed ? "flex-col justify-center gap-2 px-2" : "gap-3 px-5"}`}>
        {/* The Orqestra mark from the launch film. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand-mark.png" alt="" width={36} height={36} className="size-9 shrink-0 object-contain" />
        {!collapsed ? <span className="min-w-0 flex-1 leading-tight">
          <span className="block text-[21px] font-semibold tracking-tight text-ink">Orqestra</span>
          <span className="block truncate text-[13px] text-sidebar-muted" title={brand.name}>{brand.name}</span>
        </span> : null}
        {docked ? <button type="button" onClick={toggle} disabled={!hydrated} aria-controls="workspace-sidebar" aria-expanded={!collapsed} aria-label={label} title={label}
          className="grid size-7 shrink-0 place-items-center text-sidebar-muted opacity-60 transition duration-fast hover:bg-sidebar-hover hover:opacity-100 focus-visible:outline-brand">
          <ToggleIcon size={15} strokeWidth={1.5} aria-hidden />
        </button> : <button type="button" onClick={() => setDrawerOpen(false)} aria-label={t("sidebar.close")} className="grid size-7 shrink-0 place-items-center text-sidebar-muted hover:bg-sidebar-hover hover:text-ink focus-visible:outline-brand"><X size={16} aria-hidden /></button>}
      </div>

      <div className="relative min-h-0 flex-1 overflow-y-auto overflow-x-hidden pb-4">
        <ActiveMarker watch={`${pendingKey ?? activeItem?.key ?? ""}:${collapsed}`} />
        {visibleGroups.map((group, index) => (
          <section key={group.label} aria-label={group.title} className={index ? (collapsed ? "mt-4 border-t border-sidebar-line pt-4" : "mt-6") : undefined}>
            {!collapsed && <p aria-hidden className="px-5 pb-2 text-[11px] font-semibold uppercase tracking-wider text-sidebar-muted">{group.title}</p>}
            <ul className="grid">
              {group.items.map((item) => {
                const active = pendingKey ? pendingKey === item.key : activeItem?.key === item.key;
                const onRelatedPage = item.relatedPath && (pathname === item.relatedPath || pathname.startsWith(`${item.relatedPath}/`));
                const Icon = item.icon;
                const text = t(`nav.${item.key}`);
                const badge = item.key === "announcements" ? (account.unreadAnnouncements ?? 0) : item.key === "inbox" ? (account.unreadMail ?? 0) : item.key === "files" ? (account.unseenFiles ?? 0) : item.key === "tasks" || item.key === "task_monitor" ? (account.tasksWaiting ?? 0) : item.key === "projects" ? (account.projectRequests ?? 0) : item.key === "salary" ? (account.salaryWaiting ?? 0) : 0;
                return <li key={item.key}>
                  <Link href={item.href} onClick={() => { setDrawerOpen(false); if (!active) setClicked({ key: item.key, from: pathname }); }} aria-current={active ? (onRelatedPage ? "location" : "page") : undefined} data-active={active ? "true" : undefined} data-nav-swap title={collapsed ? text : undefined}
                    className={`relative flex min-h-9 w-full py-1.5 pointer-coarse:min-h-11 items-center z-10 text-[14px] font-medium transition-[color,padding] duration-[260ms] ease-out-soft focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand ${collapsed ? "justify-center" : "gap-3 px-3"} ${active ? "bg-brand-strong text-white" : "text-sidebar-text"}`}>
                    <Icon size={17} strokeWidth={1.5} aria-hidden className={`shrink-0 transition-colors duration-fast ${active ? "text-white" : "text-current"}`} />
                    <span className={collapsed ? "sr-only" : "min-w-0 truncate"}>{text}</span>
                    {badge > 0 ? <span className={collapsed ? "sr-only" : "ml-auto bg-brand-strong px-1.5 text-[11px] font-medium leading-5 text-white [[data-active=true]_&]:bg-white [[data-active=true]_&]:text-brand-strong"} aria-label={`${badge} unread`}>{badge}</span> : null}
                  </Link>
                </li>;
              })}
            </ul>
          </section>
        ))}
      </div>

      <AccountMenu key={docked ? "desktop" : String(drawerOpen)} account={account} collapsed={collapsed} onNavigate={() => setDrawerOpen(false)} />
    </nav>
  );

  return <>
    <button type="button" aria-label={t("sidebar.menu")} aria-controls="workspace-drawer" aria-expanded={drawerOpen} disabled={!hydrated} onClick={() => setDrawerOpen(true)}
      className="fixed left-3 top-8 z-30 grid size-9 place-items-center rounded-[9px] border border-sidebar-line bg-sidebar text-ink transition-colors duration-fast hover:bg-sidebar-hover focus-visible:outline-brand md:hidden">
      <Menu size={18} aria-hidden />
    </button>
    <dialog id="workspace-drawer" ref={drawer} aria-label={t("sidebar.menu")} onClose={() => setDrawerOpen(false)} onClick={(event) => { if (event.target === event.currentTarget) setDrawerOpen(false); }}
      className="fixed inset-0 m-0 h-dvh max-h-none w-dvw max-w-none bg-transparent p-0 backdrop:bg-ink/25 md:hidden">
      <aside className="h-full w-[min(268px,85vw)] bg-sidebar shadow-float">{drawerOpen && render(false, false)}</aside>
    </dialog>
    <aside id="workspace-sidebar" data-collapsed={storedCollapsed} className={`relative z-20 hidden shrink-0 border-r border-sidebar-line/70 bg-sidebar transition-[width] duration-base ease-out-soft motion-reduce:transition-none md:block ${storedCollapsed ? "w-16" : "w-64"}`}>
      {render(storedCollapsed, true)}
    </aside>
  </>;
}
