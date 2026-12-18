// Issue #43: the audit log and the logbook are one Logbook with two views.
import Link from "next/link";

const TABS = [
  { href: "/logbook", label: "Activity", hint: "Who did what in the company: sign-ins, changes, approvals." },
  { href: "/logbook/system", label: "System", hint: "Diagnostics for support: invite delivery, sign-in, agent job and database events." },
] as const;

export function LogbookTabs({ current }: { current: "/logbook" | "/logbook/system" }) {
  const active = TABS.find((t) => t.href === current)!;
  return (
    <div className="mb-6">
      <nav aria-label="Logbook views" className="flex gap-1 border-b border-line">
        {TABS.map((t) => (
          <Link
            key={t.href}
            href={t.href}
            aria-current={t.href === current ? "page" : undefined}
            className={`-mb-px border-b-2 px-3 py-2 text-[15px] transition-colors duration-fast ${t.href === current ? "border-brand font-medium text-ink" : "border-transparent text-muted hover:text-ink"}`}
          >
            {t.label}
          </Link>
        ))}
      </nav>
      <p className="mt-3 text-muted">{active.hint}</p>
    </div>
  );
}
