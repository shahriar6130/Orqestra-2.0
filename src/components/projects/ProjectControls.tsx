"use client";
import { Pause, Play, CheckCheck, Ban } from "lucide-react";
import { useState, useTransition } from "react";
import { projectStateAction } from "@/app/(app)/projects/actions";

const btn = "inline-flex h-10 items-center gap-2 rounded-control border border-line px-4 text-[15px] text-ink hover:bg-tint disabled:opacity-60";

export function ProjectControls({ id, state }: { id: string; state: "ACTIVE" | "ON_HOLD" | "COMPLETED" | "CANCELLED" }) {
  const [pending, start] = useTransition();
  const [confirm, setConfirm] = useState<"complete" | "cancel" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const run = (a: "hold" | "resume" | "complete" | "cancel") => start(async () => { const r = await projectStateAction(id, a); setError(r.error ?? null); if (!r.error) setConfirm(null); });
  if (state === "COMPLETED" || state === "CANCELLED") return null;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        {state === "ACTIVE" ? <button type="button" disabled={pending} onClick={() => run("hold")} className={btn}><Pause size={16} aria-hidden />Put on hold</button> : <button type="button" disabled={pending} onClick={() => run("resume")} className={btn}><Play size={16} aria-hidden />Resume</button>}
        <button type="button" onClick={() => setConfirm(confirm === "complete" ? null : "complete")} className={btn}><CheckCheck size={16} aria-hidden />Complete project</button>
        <button type="button" onClick={() => setConfirm(confirm === "cancel" ? null : "cancel")} className={`${btn} text-danger`}><Ban size={16} aria-hidden />Cancel project</button>
      </div>
      {confirm ? (
        <div className="flex max-w-[560px] flex-col gap-2 rounded-card border border-line p-3">
          <p className="text-[14px] text-ink">{confirm === "complete" ? "Mark the project finished. This works only when every task is done or cancelled." : "Cancel the project and all its open tasks. The team is not asked again."}</p>
          <button type="button" disabled={pending} onClick={() => run(confirm)} className={`inline-flex h-10 w-fit items-center rounded-control px-4 text-[15px] ${confirm === "cancel" ? "bg-danger text-white hover:bg-[#98201f]" : "bg-action text-on-action hover:bg-action-hover"}`}>{pending ? "Saving…" : confirm === "complete" ? "Yes, complete it" : "Yes, cancel it"}</button>
        </div>
      ) : null}
      {error ? <p role="alert" className="text-[13px] text-danger">{error}</p> : null}
    </div>
  );
}
