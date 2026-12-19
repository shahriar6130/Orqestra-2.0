"use client";
import { Check, X } from "lucide-react";
import { useState, useTransition } from "react";
import { decideLeaveAction } from "@/app/(app)/leave/actions";
import { useT } from "@/components/i18n/I18nProvider";
import { Button } from "@/components/ui/Button";

/** Approve or decline a waiting request. Declining asks for a short note. */
export function DecideRow({ id }: { id: string }) {
  const t = useT();
  const [pending, start] = useTransition();
  const [declining, setDeclining] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const run = (d: "APPROVED" | "REJECTED") =>
    start(async () => {
      setError(null);
      const r = await decideLeaveAction(id, d, note);
      if (r.error) setError(r.error);
    });
  return (
    <div className="mt-3 flex flex-col gap-2">
      {declining ? (
        <div className="flex flex-wrap items-center gap-2">
          <input autoFocus value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("leave.why_placeholder")} aria-label={t("leave.decline_reason_aria")} className="h-10 min-w-0 flex-1 rounded-control border border-line bg-surface px-3 text-[14px] outline-none focus:border-brand" />
          <Button variant="destructive" disabled={pending} onClick={() => run("REJECTED")}>{t("leave.decline")}</Button>
          <Button variant="secondary" disabled={pending} onClick={() => setDeclining(false)}>{t("leave.back")}</Button>
        </div>
      ) : (
        <div className="flex gap-2">
          <Button disabled={pending} onClick={() => run("APPROVED")} leading={<Check size={16} aria-hidden />}>{t("leave.approve")}</Button>
          <Button variant="destructive" disabled={pending} onClick={() => setDeclining(true)} leading={<X size={16} aria-hidden />}>{t("leave.decline")}</Button>
        </div>
      )}
      {error ? <p role="alert" className="text-[13px] text-danger">{error}</p> : null}
    </div>
  );
}
