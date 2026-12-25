"use client";
// "On website" switch for one job. On = anyone can see and apply on the public site; off = hidden from it.
import { useRouter } from "next/navigation";
import { useOptimistic, useState, useTransition } from "react";
import { setJobOnWebsiteAction } from "@/app/(app)/hiring/actions";

export function JobWebsiteToggle({ jobId, on, closed = false, title }: { jobId: string; on: boolean; closed?: boolean; title: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [shown, setShown] = useOptimistic(on);
  const [error, setError] = useState<string | null>(null);
  if (closed) return <span className="text-[13px] text-muted">Closed</span>;
  const flip = () => start(async () => {
    setError(null);
    setShown(!shown);
    const r = await setJobOnWebsiteAction(jobId, !on);
    if (!r.ok) setError(r.error);
    router.refresh();
  });
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button type="button" role="switch" aria-checked={shown} aria-label={`${title} on the website`} disabled={pending} onClick={flip} data-no-swap
        title={shown ? "Visible on the website. Click to hide it." : "Hidden from the website. Click to show it."}
        className="inline-flex items-center gap-2.5 text-[14px] text-ink disabled:opacity-60">
        <span className={`relative inline-block h-[22px] w-10 shrink-0 transition-colors duration-150 ${shown ? "bg-brand-strong" : "bg-[#b9c4d2]"}`}>
          <span className={`absolute top-[3px] size-4 bg-white transition-[left] duration-150 ${shown ? "left-[21px]" : "left-[3px]"}`} />
        </span>
        {shown ? "On website" : "Hidden"}
      </button>
      {error ? <span role="alert" className="text-[12px] text-danger">{error}</span> : null}
    </span>
  );
}
