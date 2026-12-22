"use client";

import { ChevronRight, ChevronsUpDown, LogOut, Play } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { signOut } from "@/app/session-actions";
import { useT } from "@/components/i18n/I18nProvider";
import type { RoleName } from "@/lib/roles";

export type SidebarAccount = { name: string; email: string; designation?: string; role: RoleName; demo: boolean; unreadAnnouncements?: number; unreadMail?: number; unseenFiles?: number; tasksWaiting?: number; projectRequests?: number };

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2)
  .map((part) => Array.from(part)[0]?.toUpperCase()).join("");

export function AccountMenu({ account, collapsed, onNavigate }: { account: SidebarAccount; collapsed: boolean; onNavigate?: () => void }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const detailsId = useId();
  const { name, email, designation, role, demo } = account;
  const accessRole = t(`role.${role}`);
  const title = designation?.trim() || accessRole;
  const logout = demo ? t("account.leave_demo") : t("log.out");

  useEffect(() => {
    if (!open) return;
    const onDown = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  return (
    <div ref={root} data-sidebar-account className={`relative shrink-0 border-t border-sidebar-line pt-2 pb-[max(0.625rem,env(safe-area-inset-bottom))] ${collapsed ? "mx-2" : "mx-2.5"}`}
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          event.preventDefault();
          event.stopPropagation();
          setOpen(false);
          trigger.current?.focus();
        }
      }}>
      {demo && !collapsed ? <p className="flex items-center gap-1.5 px-2.5 pb-1.5 text-[11px] font-medium text-brand-strong"><Play size={12} aria-hidden />{t("account.demo")}</p> : null}
      <button data-no-swap ref={trigger} type="button" onClick={() => setOpen((value) => !value)} aria-expanded={open}
        aria-controls={detailsId} aria-label={collapsed ? t("account.menu") : `${initials(name)} ${name} ${title} — ${t("account.menu")}`} title={collapsed ? `${name} — ${title}` : undefined}
        className={`flex min-h-11 w-full items-center rounded-[9px] text-left outline-brand group/account hover:bg-sidebar-text focus-visible:outline-2 focus-visible:-outline-offset-2 ${collapsed ? "justify-center" : "gap-2.5 px-2 py-1.5"}`}>
        <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-full bg-chip text-[11px] font-semibold text-ink">{initials(name)}</span>{" "}
        {collapsed ? null : <>
          <span className="min-w-0 flex-1 leading-tight">
            <span className="line-clamp-2 break-words font-display text-[15px] font-normal text-ink group-hover/account:text-white" title={name}>{name}</span>{" "}
            <span className="mt-0.5 line-clamp-2 break-words text-[12px] font-bold text-sidebar-text group-hover/account:text-white" title={title}>{title}</span>
          </span>
          <ChevronsUpDown size={14} aria-hidden className="shrink-0 text-sidebar-muted group-hover/account:text-white" />
        </>}
      </button>
      <div id={detailsId} data-account-details hidden={!open} className={`absolute z-30 border border-line bg-surface ${collapsed ? "bottom-2 left-full ml-3 w-56" : "inset-x-0 bottom-full mb-2"}`}>
        <div className="px-3.5 py-3">
          <p className="break-words text-sm font-normal text-ink">{name}</p>
          <p className="break-words text-xs font-bold text-sidebar-text">{title}</p>
          <p className="mt-1.5 text-xs text-muted [overflow-wrap:anywhere]">{email}</p>
          {demo && collapsed ? <p className="mt-1 text-xs text-brand-strong">{t("account.demo")}</p> : null}
        </div>
        <Link href="/preferences" onClick={() => { setOpen(false); onNavigate?.(); }}
          className="flex min-h-10 items-center justify-between gap-2 border-t border-line px-3.5 text-[13px] text-ink hover:bg-sidebar-hover focus-visible:-outline-offset-2">
          {t("account.preferences")} <ChevronRight size={14} aria-hidden className="shrink-0 text-muted" />
        </Link>
      </div>
      <form action={signOut} className="mt-0.5">
        <button type="submit" aria-label={logout} title={collapsed ? logout : undefined}
          className={`flex h-8 w-full items-center rounded-[7px] font-display text-[15px] text-sidebar-text transition-colors duration-fast hover:bg-sidebar-hover hover:text-ink focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand ${collapsed ? "justify-center" : "gap-2.5 px-2.5"}`}>
          <LogOut size={16} strokeWidth={1.7} aria-hidden className="shrink-0 text-sidebar-muted" />{collapsed ? null : logout}
        </button>
      </form>
    </div>
  );
}
