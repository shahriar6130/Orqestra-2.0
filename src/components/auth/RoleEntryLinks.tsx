import { ShieldCheck, UserRound, UsersRound } from "lucide-react";
import Link from "next/link";
import type { CSSProperties } from "react";
import { ROLE_ENTRY } from "@/lib/role-entry";
import { ROLES } from "@/lib/roles";

const icons = { SUPER_ADMIN: ShieldCheck, ADMIN: UsersRound, EMPLOYEE: UserRound };
// Same flat Metro tiles as the admin dashboard: one wide tile, two square ones.
const looks = {
  SUPER_ADMIN: { color: "#0B5566", span: "col-span-2" },
  ADMIN: { color: "#0A7F98", span: "" },
  EMPLOYEE: { color: "#19B5D1", span: "" },
} as const;

export function RoleEntryLinks() {
  return (
    <ul className="grid w-full auto-rows-[148px] grid-cols-2 gap-3 text-left">
      {ROLES.map((role, i) => {
        const entry = ROLE_ENTRY[role];
        const Icon = icons[role];
        const look = looks[role];
        return (
          <li key={role} className={look.span}>
            <Link href={entry.href} aria-label={`Enter as ${entry.label}`} style={{ background: look.color, "--i": i } as CSSProperties}
              className="tile group flex h-full flex-col items-center justify-center gap-4 p-5 text-center text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
              <span aria-hidden className="transition-transform duration-base ease-out-soft group-hover:scale-110"><Icon size={40} strokeWidth={1.3} /></span>
              <span className="font-display text-[24px] leading-tight">{entry.label}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
