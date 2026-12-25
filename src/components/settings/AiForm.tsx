"use client";
// The AI connection, as plain fields: endpoint address, API key, model, an optional embedding endpoint, limits, and a test
// for each. No drop-downs: the kind of service is worked out from the address, and the models a service lists are shown as
// buttons that fill the box.
import { Eye, EyeOff } from "lucide-react";
import { useActionState, useRef, useState, useTransition } from "react";
import { resetAiAction, saveAiAction, testAiAction, type AiFormState } from "@/app/(app)/settings/ai-actions";
import { inferProvider } from "@/lib/model-discovery";

const field = "h-11 w-full rounded-control border border-line bg-surface px-3 text-[15px] text-ink outline-none focus:border-brand";
const label = "mb-1.5 block text-[13px] font-medium text-ink";
const hint = "mt-1.5 text-[12px] text-muted";
const secondary = "inline-flex h-10 items-center rounded-control border border-line px-4 text-[15px] text-ink hover:bg-tint disabled:opacity-60";

type Saved = { provider: "mock" | "http" | "ollama" | "anthropic"; url: string; model: string; embeddingUrl: string; embeddingModel: string; timeoutMs: number; maxTokens: number; hasToken: boolean; hasEmbeddingToken: boolean } | null;

const KIND = { http: "OpenAI-style API (OpenAI, OpenRouter, Groq, LM Studio, vLLM and others)", ollama: "Ollama on a computer you control", anthropic: "Anthropic Claude" } as const;

function Key({ id, name, saved, optional }: { id: string; name: string; saved: boolean; optional?: boolean }) {
  const [shown, setShown] = useState(false);
  return (
    <div className="flex max-w-[460px] gap-2">
      <input id={id} name={name} type={shown ? "text" : "password"} autoComplete="new-password" spellCheck={false} placeholder={saved ? "Saved. Type a new key to replace it." : optional ? "Only if it differs" : "sk-…"} className={`${field} font-mono`} />
      <button type="button" onClick={() => setShown((s) => !s)} aria-label={shown ? "Hide the key" : "Show the key"} className="grid size-11 shrink-0 place-items-center rounded-control border border-line text-ink hover:bg-tint">{shown ? <EyeOff size={17} aria-hidden /> : <Eye size={17} aria-hidden />}</button>
    </div>
  );
}

/** The models a service listed, as buttons that fill a box. */
function Chips({ models, onPick }: { models: string[]; onPick: (m: string) => void }) {
  if (!models.length) return null;
  return <div className="mt-2 flex max-h-28 flex-wrap gap-1.5 overflow-y-auto" role="group" aria-label="Models this service offers">{models.map((m) => <button key={m} type="button" onClick={() => onPick(m)} className="rounded-control border border-line px-2.5 py-1 text-[13px] text-ink hover:bg-tint">{m}</button>)}</div>;
}

export function AiForm({ saved, serverDefault }: { saved: Saved; serverDefault: string }) {
  const [state, action, pending] = useActionState<AiFormState, FormData>(saveAiAction, {});
  const [reset, resetAction, resetting] = useActionState<AiFormState, FormData>(resetAiAction, {});
  const [sample, setSample] = useState(saved?.provider === "mock");
  const [url, setUrl] = useState(saved?.url ?? "");
  const [model, setModel] = useState(saved?.model ?? "");
  const [embeddingModel, setEmbeddingModel] = useState(saved?.embeddingModel ?? "");
  const [result, setResult] = useState<{ which: string; r: AiFormState } | null>(null);
  const [models, setModels] = useState<string[]>([]);
  const [busy, start] = useTransition();
  const [, startSave] = useTransition(); // submitting by hand keeps what was typed; a form action would reset the fields
  const form = useRef<HTMLFormElement>(null);
  const fe = state.fieldErrors ?? {};
  const live = !sample;
  const kind = url.trim() ? KIND[inferProvider(url.trim())] : null;

  const run = (which: "models" | "chat" | "embedding") => start(async () => {
    setResult(null);
    const r = await testAiAction(which, new FormData(form.current!));
    if (which === "models" && r.models) setModels(r.models);
    setResult({ which, r });
  });
  const shown = (...which: string[]) => result && which.includes(result.which) ? <p role={result.r.error ? "alert" : "status"} className={`text-[13px] ${result.r.error ? "text-danger" : "text-success"}`}>{result.r.error ?? result.r.ok}</p> : null;
  const err = (k: string) => (fe[k] ? <p role="alert" className="mt-1 text-[13px] text-danger">{fe[k]}</p> : null);

  return (
    <div className="max-w-[760px]">
      <p className="mb-5 text-[14px] text-muted">{saved ? "These settings are in use for every AI task." : `Nothing saved here yet, so Orqestra uses the server's default: ${serverDefault}.`}</p>
      <form ref={form} onSubmit={(e) => { e.preventDefault(); const data = new FormData(e.currentTarget); startSave(() => action(data)); }} className="grid gap-6">
        <fieldset className="grid gap-4">
          <legend className="mb-3 text-[15px] font-semibold text-ink">Language model</legend>
          <label className="flex cursor-pointer items-start gap-2.5 text-[15px] text-ink">
            <input type="checkbox" name="sample" checked={sample} onChange={(e) => setSample(e.target.checked)} className="mt-1 size-4" />
            <span><strong>Use the built-in sample AI</strong> <span className="text-muted">No connection. It answers with fixed sample results, which is fine for a demo.</span></span>
          </label>
          {live ? <>
            <div>
              <label className={label} htmlFor="ai-url">Endpoint address</label>
              <input id="ai-url" name="url" value={url} onChange={(e) => { setUrl(e.target.value); setModels([]); setResult(null); }} placeholder="https://api.openai.com/v1   or   http://localhost:11434" autoComplete="off" spellCheck={false} inputMode="url" aria-invalid={Boolean(fe.url)} className={field} />
              {err("url")}
              <p className={hint}>{kind ? <>Detected: {kind}.</> : "The base address of the service's API, for example https://api.openai.com/v1, https://api.anthropic.com/v1 or a local http://localhost:11434."}</p>
            </div>
            <div>
              <label className={label} htmlFor="ai-token">API key {saved?.hasToken ? <span className="font-normal text-muted">(saved)</span> : <span className="font-normal text-muted">(not needed for a model on your own computer)</span>}</label>
              <Key id="ai-token" name="token" saved={Boolean(saved?.hasToken)} />
              <p className={hint}>Sent only to the address above and stored on the server. It is never shown again.</p>
            </div>
            <div>
              <label className={label} htmlFor="ai-model">Model name</label>
              <input id="ai-model" name="model" value={model} onChange={(e) => setModel(e.target.value)} placeholder="for example gpt-4.1, claude-sonnet-4, llama3.1" autoComplete="off" spellCheck={false} aria-invalid={Boolean(fe.model)} className={field} />
              {err("model")}
              <div className="mt-2 flex flex-wrap items-center gap-3">
                <button type="button" disabled={busy || !url.trim()} onClick={() => run("models")} className={secondary}>Find models</button>
                <span className="text-[13px] text-muted">{models.length ? `${models.length} found. Press one to use it.` : "Asks the service which models it offers."}</span>
              </div>
              {shown("models")}
              <Chips models={models} onPick={setModel} />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className={label} htmlFor="ai-timeout">Wait up to (milliseconds)</label>
                <input id="ai-timeout" name="timeoutMs" type="number" min={1000} max={120000} step={1000} defaultValue={saved?.timeoutMs ?? 20000} className={field} />
                <p className={hint}>Local models can be slow to load; try 60000 if requests time out.</p>
              </div>
              <div>
                <label className={label} htmlFor="ai-max">Longest reply (tokens)</label>
                <input id="ai-max" name="maxTokens" type="number" min={256} max={32000} step={256} defaultValue={saved?.maxTokens ?? 4096} className={field} />
                <p className={hint}>Replies are cut off at this length.</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" disabled={busy || !url.trim() || !model.trim()} onClick={() => run("chat")} className={secondary}>Test the model</button>
              {busy ? <span className="text-[13px] text-muted">Testing…</span> : <span className="text-[13px] text-muted">Sends one tiny question with the values above, saved or not.</span>}
            </div>
            {shown("chat")}
          </> : null}
        </fieldset>

        {live ? <fieldset className="grid gap-4 border-t border-line pt-5">
          <legend className="mb-3 text-[15px] font-semibold text-ink">Embeddings <span className="font-normal text-muted">(optional)</span></legend>
          <div>
            <label className={label} htmlFor="ai-eurl">Embedding endpoint <span className="font-normal text-muted">(empty: same service as above)</span></label>
            <input id="ai-eurl" name="embeddingUrl" defaultValue={saved?.embeddingUrl ?? ""} autoComplete="off" spellCheck={false} aria-invalid={Boolean(fe.embeddingUrl)} className={field} />{err("embeddingUrl")}
          </div>
          <div>
            <label className={label} htmlFor="ai-ekey">Embedding API key {saved?.hasEmbeddingToken ? <span className="font-normal text-muted">(saved)</span> : null}</label>
            <Key id="ai-ekey" name="embeddingToken" saved={Boolean(saved?.hasEmbeddingToken)} optional />
          </div>
          <div>
            <label className={label} htmlFor="ai-emodel">Embedding model name</label>
            <input id="ai-emodel" name="embeddingModel" value={embeddingModel} onChange={(e) => setEmbeddingModel(e.target.value)} placeholder="text-embedding-3-small" autoComplete="off" spellCheck={false} className={field} />
            <Chips models={models} onPick={setEmbeddingModel} />
          </div>
          <div className="flex flex-wrap items-center gap-3"><button type="button" disabled={busy || !embeddingModel.trim()} onClick={() => run("embedding")} className={secondary}>Test embeddings</button></div>
          {shown("embedding")}
        </fieldset> : null}

        <div className="border-t border-line pt-5">
          <label className={label} htmlFor="ai-confirm">Your password <span className="font-normal text-muted">(to save or reset)</span></label>
          <input id="ai-confirm" name="password" type="password" autoComplete="current-password" className={`${field} max-w-[320px]`} />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" disabled={pending} className="inline-flex h-11 items-center rounded-control bg-action px-5 text-[15px] font-medium text-on-action hover:bg-action-hover disabled:bg-chip disabled:text-muted">{pending ? "Saving…" : "Save AI connection"}</button>
          {saved ? <button type="button" onClick={() => { const data = new FormData(form.current!); startSave(() => resetAction(data)); }} disabled={resetting} className="inline-flex h-10 items-center rounded-control bg-danger px-4 text-[15px] font-medium text-white hover:bg-[#98201f] disabled:opacity-60">Reset to server default</button> : null}
        </div>
        {state.error ? <p role="alert" className="text-[13px] text-danger">{state.error}</p> : null}
        {state.ok ? <p role="status" className="text-[13px] text-success">{state.ok}</p> : null}
        {reset.error ? <p role="alert" className="text-[13px] text-danger">{reset.error}</p> : null}
        {reset.ok ? <p role="status" className="text-[13px] text-success">{reset.ok}</p> : null}
      </form>
    </div>
  );
}
