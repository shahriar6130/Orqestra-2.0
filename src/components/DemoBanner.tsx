import { FlaskConical } from "lucide-react";
import Link from "next/link";
import { demoSite } from "@/lib/demo-site";

/** A thin strip on every page of the public demo, so nobody mistakes sample data for a real company. */
export function DemoBanner({ other }: { other: { href: string; label: string } }) {
  if (!demoSite()) return null;
  return (
    <div role="note" className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 border-b border-line bg-tint px-4 py-2 text-[13px] text-ink">
      <span className="inline-flex items-center gap-1.5 font-medium"><FlaskConical size={14} aria-hidden className="text-brand-strong" />Orqestra demo</span>
      <span className="text-muted">Sample data. Change anything: it resets every day. Server settings are locked.</span>
      <Link href={other.href} className="text-brand-strong underline underline-offset-4">{other.label}</Link>
    </div>
  );
}
