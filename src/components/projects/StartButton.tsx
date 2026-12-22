"use client";
import { Play } from "lucide-react";
import { useState, useTransition } from "react";
import { taskActionAction } from "@/app/(app)/tasks/actions";

export function StartButton({ id }: { id: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="flex flex-col gap-1">
      <button type="button" disabled={pending} onClick={() => start(async () => { const r = await taskActionAction(id, "start", ""); setError(r.error ?? null); })} className="inline-flex h-8 w-fit items-center gap-1.5 rounded-control border border-line px-3 text-[13px] text-ink hover:bg-tint disabled:opacity-60"><Play size={12} aria-hidden />{pending ? "Starting…" : "Start"}</button>
      {error ? <span role="alert" className="text-[12px] text-danger">{error}</span> : null}
    </span>
  );
}
