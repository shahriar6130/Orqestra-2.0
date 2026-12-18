"use client";
// Stage dropdown on a pipeline card (M14). Owner: Person C. Offers only the allowed moves; rejecting asks for a reason.
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { moveStageAction } from "@/app/(app)/hiring/actions";
import { Button } from "@/components/ui/Button";
import { inputCls } from "./fields";

export function KanbanStageMove({ applicationId, jobId, name, options }: { applicationId: string; jobId: string; name: string; options: { value: string; label: string }[] }) {
  const router = useRouter();
  const id = useId();
  const [to, setTo] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (options.length === 0) return null;

  function submit(stage: string, why?: string) {
    setError(null);
    setWarning(null);
    start(async () => {
      const r = await moveStageAction(applicationId, jobId, stage, why);
      if (!r.ok) return setError(r.error);
      setWarning(r.warning ?? null);
      if (r.warning) {
        const alert = document.createElement("div");
        alert.setAttribute("role", "alert");
        alert.className = "fixed bottom-4 right-4 z-50 max-w-sm rounded-card border border-line bg-surface p-4 text-ink shadow-lg";
        const message = document.createElement("p");
        message.textContent = r.warning;
        const close = document.createElement("button");
        close.textContent = "Dismiss";
        close.className = "mt-2 underline";
        close.onclick = () => alert.remove();
        alert.append(message, close);
        document.body.append(alert);
      }
      setTo("");
      setReason("");
      router.refresh();
    });
  }

  return (
    <div className="mt-3 space-y-2">
      <label htmlFor={`${id}-to`} className="sr-only">Move {name} to</label>
      <select
        id={`${id}-to`}
        value={to}
        disabled={pending}
        onChange={(e) => {
          const v = e.target.value;
          setTo(v);
          if (v && v !== "REJECTED") submit(v);
        }}
        className="h-9 w-full rounded-control border border-line bg-surface px-2 text-[13px] text-ink focus:border-brand focus:outline-none"
      >
        <option value="">Move to...</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
      {to === "REJECTED" ? (
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            submit("REJECTED", reason);
          }}
        >
          <label htmlFor={`${id}-why`} className="block text-[12px] font-medium text-ink">Short reason (sent to the candidate in a courteous email)</label>
          <input id={`${id}-why`} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} required className={`${inputCls} h-9 text-[13px]`} />
          <div className="flex gap-2">
            <Button type="submit" variant="destructive" disabled={pending}>Reject</Button>
            <Button variant="destructive" onClick={() => setTo("")}>Cancel</Button>
          </div>
        </form>
      ) : null}
      {pending ? <p role="status" className="text-[12px] text-muted">Moving...</p> : null}
      {error ? <p role="alert" className="text-[12px] text-danger">{error}</p> : null}
      {warning ? <p role="alert" className="text-[12px] text-danger">{warning}</p> : null}
    </div>
  );
}
