"use client";
// The AI connection: service, address, key, model, embedding model, limits, and tests for each.
import { useActionState, useRef, useState, useTransition } from "react";
import { resetAiAction, saveAiAction, testAiAction, type AiFormState } from "@/app/(app)/settings/ai-actions";

const field = "h-11 w-full border border-line bg-surface px-3 text-[15px] text-ink outline-none focus:border-brand";
const label = "mb-1.5 block text-[13px] font-medium text-ink";
const secondary = "inline-flex h-10 items-center border border-line px-4 text-[15px] text-ink hover:bg-tint disabled:opacity-60";

type Saved = { provider: "mock" | "http" | "ollama" | "anthropic"; url: string; model: string; embeddingUrl: string; embeddingModel: string; timeoutMs: number; maxTokens: number; hasToken: boolean; hasEmbeddingToken: boolean } | null;

const PROVIDERS = [
  ["mock", "Built-in sample AI (no connection)"], ["http", "OpenAI-compatible service"], ["ollama", "Ollama (local models)"], ["anthropic", "Anthropic Claude"],
] as const;
const PLACEHOLDER = { mock: "", http: "https://api.openai.com/v1", ollama: "http://localhost:11434/v1", anthropic: "https://api.anthropic.com/v1" } as const;

/** A drop-down of the models the service listed, with a way to type a name the service did not list. */
function ModelPick({ id, name, models, initial, placeholder, invalid }: { id: string; name: string; models: string[]; initial: string; placeholder: string; invalid?: boolean }) {
  const [value, setValue] = useState(initial);
  const [manual, setManual] = useState(false);
  const options = value && !models.includes(value) ? [value, ...models] : models;
  if (models.length === 0 || manual) {
    return <input id={id} name={name} value={value} onChange={(e) => setValue(e.target.value)} placeholder={placeholder} autoComplete="off" aria-invalid={invalid} className={field} />;
  }
  return (
    <select id={id} name={name} value={value} aria-invalid={invalid} onChange={(e) => (e.target.value === "\u0000manual" ? setManual(true) : setValue(e.target.value))} className={field}>
      <option value="">Choose a model</option>
      {options.map((m) => <option key={m} value={m}>{m}</option>)}
      <option value={"\u0000manual"}>Type a name instead…</option>
    </select>
  );
}

export function AiForm({ saved, serverDefault }: { saved: Saved; serverDefault: string }) {
  const [state, action, pending] = useActionState<AiFormState, FormData>(saveAiAction, {});
  const [reset, resetAction, resetting] = useActionState<AiFormState, FormData>(resetAiAction, {});
  const [provider, setProvider] = useState<NonNullable<Saved>["provider"]>(saved?.provider ?? "mock");
  const [result, setResult] = useState<{ which: string; r: AiFormState } | null>(null);
  const [models, setModels] = useState<string[]>([]);
  const [busy, start] = useTransition();
  const [, startSave] = useTransition(); // submitting by hand keeps what was typed; a form action would reset the fields
  const form = useRef<HTMLFormElement>(null);
  const fe = state.fieldErrors ?? {};
  const live = provider !== "mock";

  const run = (which: "models" | "chat" | "embedding") => start(async () => {
    setResult(null);
    const r = await testAiAction(which, new FormData(form.current!));
    if (which === "models" && r.models) setModels(r.models);
    setResult({ which, r });
  });
  const shown = (...which: string[]) => result && which.includes(result.which) ? <p role={result.r.error ? "alert" : "status"} className={`sm:col-span-2 text-[13px] ${result.r.error ? "text-danger" : "text-success"}`}>{result.r.error ?? result.r.ok}</p> : null;
  const err = (k: string) => (fe[k] ? <p role="alert" className="mt-1 text-[13px] text-danger">{fe[k]}</p> : null);

  return (
    <div className="max-w-[760px]">
      <p className="mb-5 text-[14px] text-muted">{saved ? "These settings are in use for every AI task." : `Nothing saved here yet, so Orqestra uses the server's default: ${serverDefault}.`}</p>
      <form ref={form} onSubmit={(e) => { e.preventDefault(); const data = new FormData(e.currentTarget); startSave(() => action(data)); }} className="grid gap-5">
        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className="mb-3 text-[15px] font-semibold text-ink">Language model</legend>
          <div className="sm:col-span-2"><label className={label} htmlFor="ai-provider">Service</label>
            <select id="ai-provider" name="provider" value={provider} onChange={(e) => setProvider(e.target.value as typeof provider)} className={field}>
              {PROVIDERS.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
            </select></div>
          {live ? <>
            <div className="sm:col-span-2"><label className={label} htmlFor="ai-url">Endpoint address</label><input id="ai-url" name="url" defaultValue={saved?.url ?? ""} placeholder={PLACEHOLDER[provider]} autoComplete="off" aria-invalid={Boolean(fe.url)} className={field} />{err("url")}</div>
            <div className="sm:col-span-2"><label className={label} htmlFor="ai-token">API key {saved?.hasToken ? "(saved; leave empty to keep)" : provider === "ollama" ? "(optional)" : ""}</label><input id="ai-token" name="token" type="password" autoComplete="new-password" className={`${field} max-w-[360px]`} /></div>
            <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
              <button type="button" disabled={busy} onClick={() => run("models")} className={secondary}>List models</button>
              <span className="text-[13px] text-muted">{models.length ? `${models.length} found. Pick one below.` : "Fetches the models this service offers."}</span>
            </div>
            {shown("models")}
            <div className="sm:col-span-2"><label className={label} htmlFor="ai-model">Model</label>
              <ModelPick id="ai-model" name="model" models={models} initial={saved?.model ?? ""} placeholder="for example gpt-4.1 or claude-sonnet" invalid={Boolean(fe.model)} />{err("model")}</div>
            <div><label className={label} htmlFor="ai-timeout">Wait up to (ms)</label><input id="ai-timeout" name="timeoutMs" type="number" min={1000} max={120000} step={1000} defaultValue={saved?.timeoutMs ?? 20000} aria-describedby={provider === "ollama" ? "ai-timeout-help" : undefined} className={field} />
              {provider === "ollama" && <p id="ai-timeout-help" className="mt-1 text-[13px] text-muted">Local models can take longer to build an agent. Try 60,000 ms if requests time out. This limit applies to every AI task.</p>}
            </div>
            <div><label className={label} htmlFor="ai-max">Longest reply (tokens)</label><input id="ai-max" name="maxTokens" type="number" min={256} max={32000} step={256} defaultValue={saved?.maxTokens ?? 4096} className={field} /></div>
            <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
              <button type="button" disabled={busy} onClick={() => run("chat")} className={secondary}>Test model</button>
              {busy ? <span className="text-[13px] text-muted">Testing…</span> : null}
            </div>
            {shown("chat")}
          </> : null}
        </fieldset>
        {live ? <fieldset className="grid gap-4 border-t border-line pt-5 sm:grid-cols-2">
          <legend className="mb-3 text-[15px] font-semibold text-ink">Embedding model <span className="font-normal text-muted">(optional)</span></legend>
          <div><label className={label} htmlFor="ai-emodel">Model</label><ModelPick id="ai-emodel" name="embeddingModel" models={models} initial={saved?.embeddingModel ?? ""} placeholder="text-embedding-3-small" /></div>
          <div><label className={label} htmlFor="ai-eurl">Address (empty: same service)</label><input id="ai-eurl" name="embeddingUrl" defaultValue={saved?.embeddingUrl ?? ""} autoComplete="off" aria-invalid={Boolean(fe.embeddingUrl)} className={field} />{err("embeddingUrl")}</div>
          <div className="sm:col-span-2"><label className={label} htmlFor="ai-ekey">Key for this address {saved?.hasEmbeddingToken ? "(saved; leave empty to keep)" : "(only if it differs)"}</label><input id="ai-ekey" name="embeddingToken" type="password" autoComplete="new-password" className={`${field} max-w-[360px]`} /></div>
          <div className="flex flex-wrap items-center gap-3 sm:col-span-2"><button type="button" disabled={busy} onClick={() => run("embedding")} className={secondary}>Test embedding</button></div>
          {shown("embedding")}
        </fieldset> : null}
        <div className="border-t border-line pt-5"><label className={label} htmlFor="ai-confirm">Your password (to save or reset)</label><input id="ai-confirm" name="password" type="password" autoComplete="current-password" className={`${field} max-w-[320px]`} /></div>
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" disabled={pending} className="inline-flex h-11 items-center bg-action px-5 text-[15px] font-medium text-on-action hover:bg-action-hover disabled:bg-chip disabled:text-muted">{pending ? "Saving…" : "Save AI connection"}</button>
          {saved ? <button type="button" onClick={() => { const data = new FormData(form.current!); startSave(() => resetAction(data)); }} disabled={resetting} className="inline-flex h-10 items-center bg-danger px-4 text-[15px] font-medium text-white hover:bg-[#98201f] disabled:opacity-60">Reset to server default</button> : null}
        </div>
        {state.error ? <p role="alert" className="text-[13px] text-danger">{state.error}</p> : null}
        {state.ok ? <p role="status" className="text-[13px] text-success">{state.ok}</p> : null}
        {reset.error ? <p role="alert" className="text-[13px] text-danger">{reset.error}</p> : null}
        {reset.ok ? <p role="status" className="text-[13px] text-success">{reset.ok}</p> : null}
      </form>
    </div>
  );
}
