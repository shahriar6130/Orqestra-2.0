"use client";
import { useState, useTransition } from "react";
import { removeMemberAction } from "@/app/(app)/projects/actions";

export function MemberActions({ projectId, userId, label }: { projectId: string; userId: string; label: "Remove" | "Leave project" }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="inline-flex flex-col items-end gap-1">
      <button type="button" disabled={pending} onClick={() => { if (window.confirm(label === "Leave project" ? "Leave this project?" : "Remove this person from the project? Their open tasks go back to the project owner.")) start(async () => { const r = await removeMemberAction(projectId, userId); setError(r.error ?? null); }); }} className="text-[13px] text-danger underline underline-offset-4 disabled:opacity-60">{pending ? "Saving…" : label}</button>
      {error ? <span role="alert" className="max-w-[260px] text-right text-[12px] text-danger">{error}</span> : null}
    </span>
  );
}
