"use client";

import { agentText } from "@/lib/agent-text";
import { useHydrated } from "@/lib/use-hydrated";
import { useActionState, useState } from "react";
import { Button } from "@/components/ui/Button";
import { compileAgentAction, previewDryRun, submitAgentReview, type DryRunState } from "@/app/(app)/agents/actions";
import { AgentRuleSummary, DryRunSample } from "./AgentRuleSummary";
import { AgentFormAction } from "./AgentFormAction";

const field = "w-full rounded-control border border-line bg-surface p-3 text-sm text-ink placeholder:text-muted";

export function AgentStudio({ examples, agentId, initialRequest = "", locale = "en" }: {
  examples: string[];
  agentId?: string;
  initialRequest?: string;
  locale?: string;
}) {
  const [compiled, compile, pending] = useActionState(compileAgentAction.bind(null, agentId), {});
  const tr = (text: string, values?: Record<string, string | number>) => agentText(locale, text, values);
  const [request, setRequest] = useState(initialRequest);
  const ready = useHydrated();
  return (
    <div className="space-y-6">
      <ol aria-label={tr("Studio progress")} className="flex flex-wrap gap-2 text-sm">
        {["Describe", "Dry run", "Review", "Published"].map((step, index) => {
          const current = index === (compiled.preview ? 1 : 0);
          return (
            <li key={step} aria-current={current ? "step" : undefined} className="flex items-center gap-2 rounded-full border border-line px-3 py-1.5 text-muted aria-[current=step]:border-transparent aria-[current=step]:bg-action aria-[current=step]:text-on-action">
              <span aria-hidden className="tabular-nums">{index + 1}</span>{tr(step)}
            </li>
          );
        })}
      </ol>
      <div className="grid items-start gap-6 xl:grid-cols-2">
        <form action={compile}>
          <fieldset disabled={!ready || pending} className="space-y-4">
          <div>
            <label htmlFor="agent-request" className="mb-2 block font-semibold">{tr("What should the agent look for?")}</label>
            <textarea id="agent-request" className={field} name="request" rows={5} maxLength={600}
              placeholder={tr("Describe the records to check, when to run, and who should see the proposal.")}
              value={request} onChange={(event) => setRequest(event.target.value)} />
          </div>
          <Button type="submit" disabled={pending}>{pending ? tr("Compiling…") : tr("Compile")}</Button>
          <div>
            <h2 className="mb-2 text-sm font-semibold">{tr("Example requests")}</h2>
            <ul className="space-y-2">
              {examples.map((example) => <li key={example}>
                <button type="button" onClick={() => setRequest(tr(example))} className="rounded-control border border-line bg-surface px-3 py-2.5 text-left text-sm text-ink hover:border-brand hover:bg-tint">{tr(example)}</button>
              </li>)}
            </ul>
          </div>
          {compiled.error && (
            <div role="alert" className={compiled.unavailable ? "space-y-3 rounded-control bg-tint p-4 text-ink" : "text-sm text-danger"}>
              <p>{tr(compiled.error)}</p>
              {compiled.unavailable && <div className="flex flex-wrap gap-2" aria-label={tr("Manual rules")}>
                {["Use handover rule", "Use pending leave rule", "Use late arrival rule"].map((label, index) => (
                  <Button key={label} type="submit" name="example" value={String(index)} variant="secondary" disabled={pending}>{tr(label)}</Button>
                ))}
              </div>}
            </div>
          )}
          </fieldset>
        </form>
        {compiled.preview && <AgentRuleSummary locale={locale} {...compiled.preview} />}
      </div>
      {compiled.preview && <StudioDryRun locale={locale} key={compiled.preview.token} token={compiled.preview.token} />}
    </div>
  );
}

function StudioDryRun({ token, locale }: { token: string; locale: string }) {
  const tr = (text: string, values?: Record<string, string | number>) => agentText(locale, text, values);
  const [result, run, pending] = useActionState<DryRunState, FormData>(previewDryRun.bind(null, token), {});
  return (
    <div className="space-y-4">
      <form action={run}>
        <Button type="submit" variant="secondary" disabled={pending}>{pending ? tr("Running preview…") : tr("Run dry run")}</Button>
        {result.error && <p role="alert" className="mt-2 text-sm text-danger">{tr(result.error)}</p>}
      </form>
      {result.sample && <DryRunSample locale={locale} {...result.sample} />}
      {result.sample && result.versionId && <AgentFormAction locale={locale} action={submitAgentReview.bind(null, result.versionId)}
        label={tr("Submit for review")} pendingLabel={tr("Submitting…")} variant="primary" />}
    </div>
  );
}
