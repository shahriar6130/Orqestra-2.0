// Page title row and the "coming soon" body used by stub routes. Owner: Person A.
import type { ReactNode } from "react";

export function PageHeader({ title, description, action }: { title: string; description?: ReactNode; action?: ReactNode }) {
  return (
    <header className="mb-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[28px] font-semibold leading-9 text-ink">{title}</h1>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>
      {description ? <p className="mt-1 max-w-[60ch] text-muted">{description}</p> : null}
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
