import { HiringFrame } from "@/components/layout/frames";
import { NavTitle } from "@/components/layout/NavTitle";

// Exactly what the page shows before its data arrives: the same title, links and table frame.
export default function Loading() {
  return (
    <div>
      <NavTitle fallback="Hiring" />
      <div className="mb-4 flex flex-wrap items-center justify-end gap-4">
        <span className="text-[15px] text-brand-strong underline underline-offset-4">Open the pipeline</span>
        <span className="inline-flex h-10 items-center gap-2 rounded-control bg-action px-4 text-[15px] font-medium text-on-action">+ New job</span>
      </div>
      <HiringFrame />
    </div>
  );
}
