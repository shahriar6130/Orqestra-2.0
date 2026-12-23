"use client";
// The AI step of setup. One address (+ key for a cloud service), a model, and buttons to list models and test.
// Works for a model on this computer (Ollama, LM Studio, vLLM...) and for a cloud service (OpenAI, OpenRouter, Groq, Anthropic...).
import { Eye, EyeOff } from "lucide-react";
import { useState, useTransition } from "react";
import { inferProvider } from "@/lib/model-discovery";
import { discoverSetupModels, testSetupAi, type SetupAiResult } from "./model-actions";

const label = "mb-1.5 block text-[13px] font-medium text-ink";

type Props = {
  field: string; provider: string; url: string; token: string; model: string; serverConfigured: boolean;
  errors: { aiUrl?: string; aiModel?: string };
  set: (key: "aiProvider" | "aiUrl" | "aiToken" | "aiModel", value: string) => void;
};

export function AiConnectionFields({ field, provider, url, token, model, serverConfigured, errors, set }: Props) {
  const own = provider !== "configured" && provider !== "mock";
  const [shown, setShown] = useState(false);
  const [models, setModels] = useState<string[]>([]);
  const [status, setStatus] = useState<SetupAiResult>({});
  const [busy, start] = useTransition();
  const input = { provider: inferProvider(url), url, token, model };
  const run = (fn: () => Promise<SetupAiResult>, keepModels = false) => start(async () => { const r = await fn(); setStatus(r); if (!keepModels && r.models) setModels(r.models); });
  const mode = (m: "own" | "mock" | "configured") => { setStatus({}); set("aiProvider", m === "own" ? inferProvider(url) : m); };
  const radio = "flex cursor-pointer items-start gap-2 text-[15px] text-ink";

  return (
    <div className="grid gap-3 rounded-control border border-line p-4">
      <fieldset>
        <legend className={label}>AI for agents and hiring</legend>
        <div className="flex flex-col gap-2">
          <label className={radio}><input type="radio" name="aiMode" checked={own} onChange={() => mode("own")} className="mt-1" /><span><strong>My own AI service</strong>: on this computer (Ollama, LM Studio) or in the cloud (OpenAI, Claude, OpenRouter, Groq...)</span></label>
          <label className={radio}><input type="radio" name="aiMode" checked={provider === "mock"} onChange={() => mode("mock")} className="mt-1" /><span><strong>Built-in sample AI</strong>: no connection needed, answers with fixed sample results. Good for a first look.</span></label>
          {serverConfigured ? <label className={radio}><input type="radio" name="aiMode" checked={provider === "configured"} onChange={() => mode("configured")} className="mt-1" /><span><strong>Use the server&rsquo;s setting</strong></span></label> : null}
        </div>
      </fieldset>

      {own ? <>
        <div>
          <label htmlFor="aiUrl" className={label}>Service address</label>
          <input id="aiUrl" type="text" inputMode="url" spellCheck={false} autoComplete="off" maxLength={512} className={field} value={url} placeholder="https://api.openai.com/v1   or   http://localhost:11434"
            aria-invalid={errors.aiUrl ? true : undefined} onChange={(e) => { setStatus({}); setModels([]); set("aiUrl", e.target.value.trim()); set("aiProvider", inferProvider(e.target.value.trim())); }} />
          {errors.aiUrl ? <p role="alert" className="mt-1.5 text-[13px] text-danger">{errors.aiUrl}</p> : <p className="mt-1.5 text-[12px] text-muted">The address of the service&rsquo;s API. Common ones: OpenAI https://api.openai.com/v1, Claude https://api.anthropic.com, OpenRouter https://openrouter.ai/api/v1, Groq https://api.groq.com/openai/v1, Ollama http://localhost:11434.</p>}
        </div>
        <div>
          <label htmlFor="aiToken" className={label}>API key (leave empty for a model on this computer)</label>
          <div className="flex gap-2">
            <input id="aiToken" type={shown ? "text" : "password"} spellCheck={false} autoComplete="off" maxLength={500} className={`${field} font-mono`} value={token} onChange={(e) => { setStatus({}); set("aiToken", e.target.value); }} />
            <button type="button" onClick={() => setShown((s) => !s)} aria-label={shown ? "Hide the key" : "Show the key"} className="grid h-11 w-11 shrink-0 place-items-center rounded-control border border-line text-ink hover:bg-tint">{shown ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}</button>
          </div>
          <p className="mt-1.5 text-[12px] text-muted">Sent only to the address above, and stored on the server. It is never shown again.</p>
        </div>
        <div>
          <label htmlFor="aiModel" className={label}>Model</label>
          <div className="flex gap-2">
            <input id="aiModel" maxLength={150} spellCheck={false} autoComplete="off" className={field} value={model} placeholder="Type a model name, or press Find models" aria-invalid={errors.aiModel ? true : undefined} onChange={(e) => { setStatus({}); set("aiModel", e.target.value); }} />
            <button type="button" disabled={busy || !url.trim()} onClick={() => run(() => discoverSetupModels(input))} className="h-11 shrink-0 rounded-control border border-line px-4 text-[15px] text-ink hover:bg-tint disabled:opacity-60">{busy ? "Working…" : "Find models"}</button>
          </div>
          {models.length ? <div role="group" aria-label="Models this service offers" className="mt-2 flex max-h-28 flex-wrap gap-1.5 overflow-y-auto">{models.map((m) => <button key={m} type="button" onClick={() => set("aiModel", m)} aria-pressed={m === model} className={`rounded-control border px-2.5 py-1 text-[13px] ${m === model ? "border-brand bg-tint text-brand-strong" : "border-line text-ink hover:bg-tint"}`}>{m}</button>)}</div> : null}
          {errors.aiModel ? <p role="alert" className="mt-1.5 text-[13px] text-danger">{errors.aiModel}</p> : null}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" disabled={busy || !url.trim() || !model.trim()} onClick={() => run(() => testSetupAi(input), true)} className="h-10 rounded-control border border-line px-4 text-[15px] text-ink hover:bg-tint disabled:opacity-60">{busy ? "Testing…" : "Test the connection"}</button>
          <span className="text-[12px] text-muted">Sends one tiny question to the model. A local model may need a minute to load.</span>
        </div>
        {status.ok ? <p role="status" className="text-[13px] text-success">{status.ok}</p> : null}
        {status.error ? <p role="alert" className="text-[13px] text-danger">{status.error}</p> : null}
      </> : null}
    </div>
  );
}
