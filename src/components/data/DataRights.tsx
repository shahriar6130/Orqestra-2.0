"use client";
import { Download, Search, ShieldAlert } from "lucide-react";
import { useActionState, useState, useTransition } from "react";
import {
  anonymiseCandidateAction, lookupCandidateAction, type ActionResult, type LookupState,
} from "@/app/(app)/settings/data/actions";
import { Button } from "@/components/ui/Button";
import { StatusPill } from "@/components/ui/Status";

const field = "h-11 w-full max-w-[360px] rounded-control border border-line bg-surface px-3 text-[15px] text-ink outline-none focus:border-brand";

export function DataRights() {
  const [state, action, searching] = useActionState<LookupState, FormData>(lookupCandidateAction, {});
  const [confirming, setConfirming] = useState(false);
  const [result, setResult] = useState<ActionResult | null>(null);
  const [pending, start] = useTransition();
  const c = state.candidate;

  return (
    <div className="flex flex-col gap-4">
      <form action={action} onSubmit={() => { setConfirming(false); setResult(null); }} className="flex flex-wrap items-end gap-3">
        <div className="w-full max-w-[360px]">
          <label htmlFor="candidate-email" className="mb-1.5 block text-[13px] font-medium text-ink">Candidate email</label>
          <input id="candidate-email" name="email" type="email" required className={field} />
        </div>
        <Button type="submit" variant="secondary" disabled={searching} leading={<Search size={16} aria-hidden />}>Find</Button>
      </form>
      {state.error ? <p role="alert" className="text-[13px] text-danger">{state.error}</p> : null}
      {state.searched && c === null ? <p className="text-muted">No candidate with that email.</p> : null}
      {c ? (
        <div className="flex flex-col gap-4 rounded-control border border-line p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-medium text-ink">{c.name}</p>
              <p className="text-[13px] text-muted">{c.email} · {c.applications} {c.applications === 1 ? "application" : "applications"}</p>
            </div>
            {c.anonymised || result?.ok ? <StatusPill tone="neutral">Anonymised</StatusPill> : null}
          </div>
          {!c.anonymised && !result?.ok ? (
            <div className="flex flex-wrap gap-3">
              <a
                href={`/api/data/export?candidateId=${encodeURIComponent(c.id)}`}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-control border border-line bg-surface px-4 text-[15px] font-medium text-ink transition-colors hover:bg-tint"
              >
                <Download size={16} aria-hidden />Download data copy
              </a>
              {!confirming ? (
                <Button variant="destructive" onClick={() => setConfirming(true)} leading={<ShieldAlert size={16} aria-hidden />}>Anonymise</Button>
              ) : null}
            </div>
          ) : null}
          {confirming && !result?.ok ? (
            <div role="alertdialog" aria-label="Confirm anonymisation" className="rounded-control border border-danger p-4">
              <p className="font-medium text-ink">Anonymise {c.name}?</p>
              <p className="mt-1 text-muted">
                Name, email and phone are replaced, resume files and text are deleted, and evaluation text and notes are removed.
                Stage history and counts stay. This cannot be undone. Download a data copy first if you need one.
              </p>
              <div className="mt-3 flex gap-3">
                <Button
                  variant="destructive"
                  disabled={pending}
                  onClick={() => start(async () => { setResult(await anonymiseCandidateAction(c.id)); setConfirming(false); })}
                >
                  Yes, anonymise permanently
                </Button>
                <Button variant="destructive" disabled={pending} onClick={() => setConfirming(false)}>Cancel</Button>
              </div>
            </div>
          ) : null}
          {result ? <p role="status" className={`text-[13px] ${result.ok ? "text-ink" : "text-danger"}`}>{result.message}</p> : null}
        </div>
      ) : null}
    </div>
  );
}
