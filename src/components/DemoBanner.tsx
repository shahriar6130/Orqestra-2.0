import { demoSite } from "@/lib/demo-site";

const WHO = [["SUPER_ADMIN", "Super Admin"], ["ADMIN", "HR Admin"], ["EMPLOYEE", "Employee"], ["CANDIDATE", "Candidate"]] as const;

/** A thin strip on every page of the public demo: says it is sample data, and switches who you are with one click. */
export function DemoBanner({ other }: { other: { href: string; label: string } }) {
  if (!demoSite()) return null;
  return (
    <div role="note" className="relative z-40 flex flex-wrap items-center justify-center gap-x-5 gap-y-1 border-b border-line bg-[#f4f4f9] px-4 py-2 text-[13px] text-ink">
      <span className="inline-flex items-center gap-2 font-semibold"><span className="bg-[#121212] px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-white">Demo</span>You are looking at a demo</span>
      <span className="text-muted">The people and jobs are made up, and it resets overnight.</span>
      <nav aria-label="Switch demo user" className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="text-muted">View as:</span>
        {WHO.map(([key, label]) => <a key={key} href={`/api/demo/enter?as=${key}`} className="font-medium text-brand-strong underline underline-offset-4">{label}</a>)}
      </nav>
      <a href={other.href} className="text-muted underline underline-offset-4 hover:text-ink">{other.label}</a>
    </div>
  );
}
