import { ArrowRight, ShieldCheck, UserRound, UsersRound } from "lucide-react";
import Link from "next/link";
import type { CSSProperties } from "react";
import { ROLE_ENTRY } from "@/lib/role-entry";
import { ROLES } from "@/lib/roles";

const icons = { SUPER_ADMIN: ShieldCheck, ADMIN: UsersRound, EMPLOYEE: UserRound };
const colors = {
  SUPER_ADMIN: "bg-tint text-brand-strong",
  ADMIN: "bg-slate-100 text-slate-700",
  EMPLOYEE: "bg-sky-50 text-sky-700",
};

export function RoleEntryLinks() {
  return (
    <ul className="grid w-full gap-3 text-left">
      {ROLES.map((role, i) => {
        const entry = ROLE_ENTRY[role];
        const Icon = icons[role];
        return (
          <li key={role}>
            <Link href={entry.href} aria-label={`Enter as ${entry.label}`} style={{ "--i": i } as CSSProperties}
              className="office-role-link tile group grid h-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-card border border-line bg-white p-4 text-ink hover:border-brand">
              <span className={`grid size-10 place-items-center rounded-control ${colors[role]}`}><Icon size={20} aria-hidden /></span>
              <span className="text-[16px] font-semibold leading-tight">{entry.label}</span>
              <ArrowRight size={18} aria-hidden className="text-muted transition-transform group-hover:translate-x-1" />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
