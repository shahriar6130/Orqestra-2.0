"use client";
import { useState, useTransition } from "react";
import { cancelLeaveAction } from "@/app/(app)/leave/actions";
import { useT } from "@/components/i18n/I18nProvider";

export function CancelButton({ id }: { id: string }) {
  const t = useT();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="inline-flex items-center gap-2">
      <button type="button" disabled={pending} onClick={() => start(async () => { const r = await cancelLeaveAction(id); if (r.error) setError(r.error); })} className="bg-danger px-3 py-1 text-[13px] text-white hover:bg-[#98201f] disabled:opacity-50">
        {pending ? t("leave.cancelling") : t("leave.cancel")}
      </button>
      {error ? <span role="alert" className="text-[13px] text-danger">{error}</span> : null}
    </span>
  );
}
