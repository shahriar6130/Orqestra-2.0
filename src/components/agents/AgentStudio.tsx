"use client";

import { agentText } from "@/lib/agent-text";
import { useHydrated } from "@/lib/use-hydrated";
import { useActionState, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { compileAgentAction, previewDryRun, submitAgentReview, type DryRunState } from "@/app/(app)/agents/actions";
import { AgentRuleSummary, DryRunSample } from "./AgentRuleSummary";
import { AgentFormAction } from "./AgentFormAction";
import { ArrowRight, ArrowUpLeft, CalendarClock, Check, ClipboardList, Clock3 } from "lucide-react";

const templates = [
  [ClipboardList, "Handover", "Unclaimed tasks before departure"],
  [CalendarClock, "Leave requests", "Pending for more than two days"],
  [Clock3, "Late arrivals", "Daily report · Pay is excluded"],
] as const;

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
  const input = useRef<HTMLTextAreaElement>(null);
  const [submitted, setSubmitted] = useState<string>();
  const fresh = submitted === request && !pending;
  const preview = fresh ? compiled.preview : undefined;
  return (
    <div className="space-y-6">
      <ol aria-label={tr("Studio progress")} className="flex items-center gap-2 text-xs text-muted sm:gap-4 sm:text-sm">
        {["Describe", "Dry run", "Review", "Published"].map((step, index) => {
          const current = index === (preview ? 1 : 0);
          return <li key={step} aria-current={current ? "step" : undefined}
            className="flex items-center gap-1.5 whitespace-nowrap not-last:flex-1 not-last:after:h-px not-last:after:flex-1 not-last:after:bg-line aria-[current=step]:font-semibold aria-[current=step]:text-brand-strong sm:gap-3">
            <span aria-hidden className={`hidden size-6 place-items-center rounded-full text-xs sm:grid ${current ? "bg-action text-on-action" : "border border-line"}`}>
              {preview && index === 0 ? <Check size={14} /> : index + 1}
            </span>{tr(step)}
          </li>;
        })}
      </ol>
      <form action={compile} onSubmit={() => setSubmitted(request)}>
        <fieldset disabled={!ready || pending} className="min-w-0">
          <div className="grid overflow-hidden rounded-card border border-line bg-surface lg:grid-cols-[minmax(0,1fr)_330px]">
            <div className="flex min-w-0 flex-col gap-4 p-5 sm:p-7">
              <label htmlFor="agent-request" className="text-xl font-semibold tracking-tight">{tr("What should the agent look for?")}</label>
              <div className="flex flex-1 flex-col rounded-control border border-line focus-within:border-brand-strong focus-within:ring-2 focus-within:ring-brand-strong/15">
                <textarea ref={input} id="agent-request" name="request" rows={5} maxLength={600}
                  className="block min-h-32 w-full flex-1 resize-y border-0 bg-transparent p-4 text-base leading-relaxed text-ink outline-none placeholder:text-muted"
                  placeholder={tr("Describe the records to check, when to run, and who should see the proposal.")}
                  value={request} onChange={event => setRequest(event.target.value)} />
                <div className="flex items-center justify-between gap-2 p-3 pl-4">
                  <span className="text-xs tabular-nums text-muted">{request.length} / 600</span>
                  <Button type="submit" disabled={pending}>{pending ? tr("Compiling…") : tr("Compile")}<ArrowRight size={16} /></Button>
                </div>
              </div>
            </div>
            <aside className="border-t border-line bg-tint/50 px-5 py-5 lg:border-l lg:border-t-0 lg:py-7">
              <h2 className="mb-2 text-sm font-semibold text-muted">{tr("Example requests")}</h2>
              <ul className="divide-y divide-line">
                {examples.map((example, i) => {
                  const [Icon, title, hint] = templates[i];
                  const text = tr(example);
                  return <li key={example}>
                    <button type="button" data-no-swap title={text}
                      onClick={() => { setRequest(text); input.current?.focus(); }}
                      className="group flex w-full items-center gap-3 py-4 text-left text-sm hover:text-brand-strong">
                      <Icon size={18} className="shrink-0 text-brand-strong" />
                      <span className="flex-1"><strong className="block font-medium">{tr(title)}</strong><span className="mt-0.5 block text-[13px] leading-5 text-muted">{tr(hint)}</span></span>
                      <span className="sr-only">{text}</span>
                      <ArrowUpLeft size={16} className="text-muted transition-transform group-hover:-translate-x-0.5 group-hover:-translate-y-0.5" />
                    </button>
                  </li>;
                })}
              </ul>
            </aside>
          </div>
          {fresh && compiled.error && (
            <div role="alert" className={compiled.unavailable ? "space-y-3 rounded-control bg-tint p-4 text-ink" : "mt-3 text-sm text-danger"}>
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
      {preview && <AgentRuleSummary locale={locale} {...preview} />}
      {preview && <StudioDryRun locale={locale} key={preview.token} token={preview.token} />}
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
