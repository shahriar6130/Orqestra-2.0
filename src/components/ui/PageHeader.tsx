// Page title row and the "coming soon" body used by stub routes. Owner: Person A.
import type { ReactNode } from "react";

export function PageHeader({ title, description, action }: { title: string; description?: ReactNode; action?: ReactNode }) {
  return (
    <header className="mb-5 min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[clamp(26px,3vw,34px)] leading-tight text-ink">{title}</h1>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>
      {description ? <p className="mt-2 max-w-[60ch] leading-relaxed text-muted">{description}</p> : null}
    </header>
  );
}

/** Stub body for a route whose module is built in a later phase. */
export function ComingSoon({ title, module, phase }: { title: string; module: string; phase: string }) {
  return (
    <div>
      <PageHeader title={title} />
      <div className="rounded-card border border-dashed border-line bg-bg p-6">
        <p className="text-ink" title={`${module} · ${phase}`}>Not available yet.</p>
      </div>
    </div>
  );
}
