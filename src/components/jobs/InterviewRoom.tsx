"use client";
// The AI interview room. The interviewer asks one question at a time; the candidate answers by voice or by typing.
// Voice runs on the candidate's own device: Piper reads each question aloud, Whisper turns the spoken answer into text,
// which they can fix before sending. Only the text is sent to the server.
import { AudioLines, Check, Keyboard, LoaderCircle, Lock, Mic, RotateCcw, Send, Square, Volume2, VolumeX } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { answerAction, resumeInterviewAction, startInterviewAction } from "@/app/(public)/jobs/actions";
import { ANSWER_MAX } from "@/lib/ai-interview";
import { onVoiceProgress, prepareVoice, speak, startRecording, stopSpeech, transcribe, type Recording } from "@/lib/voice/client";

type Turn = { role: "AI" | "CANDIDATE"; text: string };
type Props = { applicationId: string; state: "INVITED" | "IN_PROGRESS" | "COMPLETED"; turns: Turn[]; total: number; answered: number; needsAdvance: boolean };
type Phase = "idle" | "preparing" | "speaking" | "recording" | "transcribing";

export function InterviewRoom({ applicationId, state, turns, total, answered, needsAdvance }: Props) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [voice, setVoice] = useState(false);
  const [phase, setPhase] = useState<Phase>("idle");
  const [level, setLevel] = useState(0);
  const [prep, setPrep] = useState({ whisper: 0, piper: 0 });
  const [pending, setPending] = useState<{ text: string; at: number } | null>(null);
  const recording = useRef<Recording | null>(null);
  const spoken = useRef(-1);
  const resumed = useRef(false);
  const pendingAnswer = pending && pending.at === answered ? pending.text : null;

  useEffect(() => onVoiceProgress((stage, pct) => setPrep((p) => ({ ...p, [stage]: pct }))), []);
  useEffect(() => () => { stopSpeech(); recording.current?.cancel(); }, []);
  useEffect(() => {
    if (needsAdvance && !resumed.current) { resumed.current = true; start(async () => { await resumeInterviewAction(applicationId); router.refresh(); }); }
  }, [needsAdvance, applicationId, router]);

  const lastAi = [...turns].reverse().find((t) => t.role === "AI");
  const aiIndex = turns.filter((t) => t.role === "AI").length;
  const waiting = state === "IN_PROGRESS" && (busy || pendingAnswer !== null || needsAdvance);

  const say = useCallback(async (text: string) => {
    setPhase("speaking");
    await speak(text);
    setPhase((p) => (p === "speaking" ? "idle" : p));
  }, []);

  // Read each new question aloud once.
  useEffect(() => {
    if (voice && state === "IN_PROGRESS" && lastAi && !waiting && spoken.current !== aiIndex) { spoken.current = aiIndex; void say(lastAi.text); }
  }, [voice, state, lastAi, aiIndex, waiting, say]);

  async function enableVoice(): Promise<boolean> {
    if (voice) return true;
    setError(null); setPhase("preparing");
    try {
      await Promise.all([prepareVoice("piper"), prepareVoice("whisper")]);
      setVoice(true); setPhase("idle"); return true;
    } catch {
      setPhase("idle"); setError("Voice could not start on this device. You can still type your answers."); return false;
    }
  }

  const run = (fn: () => Promise<{ error?: string }>, onFail?: () => void) => start(async () => {
    setError(null);
    const r = await fn();
    if (r.error) { setError(r.error); onFail?.(); return; }
    router.refresh();
  });

  const send = () => {
    const text = draft.trim();
    if (!text || busy) return;
    stopSpeech(); setPending({ text, at: answered }); setDraft("");
    run(() => answerAction(applicationId, text), () => { setDraft(text); setPending(null); });
  };

  async function toggleMic() {
    if (phase === "recording") {
      setPhase("transcribing");
      try {
        const blob = await recording.current!.stop(); recording.current = null;
        const text = await transcribe(blob);
        if (text) setDraft((d) => (d.trim() ? `${d.trim()} ${text}` : text).slice(0, ANSWER_MAX));
        else setError("We did not hear anything. Try again, a little closer to the microphone.");
      } catch { setError("We could not turn that into text. Try again, or type your answer."); }
      setPhase("idle"); return;
    }
    if (phase !== "idle" && phase !== "speaking") return;
    setError(null); stopSpeech();
    if (!(await enableVoice())) return;
    try { recording.current = await startRecording(setLevel); setPhase("recording"); }
    catch { setPhase("idle"); setError("The microphone is blocked. Allow it in your browser's address bar, or type your answer."); }
  }

  const muteToggle = () => { if (voice && phase === "speaking") { stopSpeech(); setPhase("idle"); } else if (voice) { setVoice(false); stopSpeech(); setPhase("idle"); } else void enableVoice(); };

  // ---------- Before the interview ----------
  if (state === "INVITED" && turns.length === 0) {
    const begin = (withVoice: boolean) => async () => { if (withVoice && !(await enableVoice())) return; run(() => startInterviewAction(applicationId)); };
    const downloading = phase === "preparing";
    return (
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
        <section className="border border-line bg-surface/90 p-8">
          <h2 className="font-display text-[32px] leading-10 text-ink">Your interview is ready</h2>
          <ul className="mt-5 space-y-3 text-[16px] leading-7 text-ink">
            <li className="flex gap-3"><Check size={18} aria-hidden className="mt-1.5 shrink-0 text-brand-strong" />{total} short questions, one at a time. About {Math.max(10, total * 4)} minutes.</li>
            <li className="flex gap-3"><Check size={18} aria-hidden className="mt-1.5 shrink-0 text-brand-strong" />Talk or type, and switch whenever you like. Your answers are saved as you go.</li>
            <li className="flex gap-3"><Check size={18} aria-hidden className="mt-1.5 shrink-0 text-brand-strong" />An AI asks the questions. It does not score you or decide anything. A person reads your answers.</li>
            <li className="flex gap-3"><Check size={18} aria-hidden className="mt-1.5 shrink-0 text-brand-strong" />Real examples from your own work are best. No tricks, no time pressure.</li>
          </ul>
          {error ? <p role="alert" className="mt-5 text-[14px] text-danger">{error}</p> : null}
        </section>
        <section aria-label="How do you want to answer?" className="space-y-3">
          <button type="button" disabled={busy || downloading} onClick={begin(true)} className="group flex w-full items-start gap-4 bg-action p-6 text-left text-on-action transition-colors duration-fast hover:bg-action-hover disabled:opacity-70">
            <span className="grid size-12 shrink-0 place-items-center bg-white/15">{downloading ? <LoaderCircle size={24} aria-hidden className="animate-spin" /> : <Mic size={24} aria-hidden />}</span>
            <span className="flex flex-col gap-1">
              <span className="font-display text-[22px] leading-7">{downloading ? "Getting the voice ready…" : "Talk it through"}</span>
              <span className="text-[14px] leading-6 text-on-action/85">{downloading ? `Whisper ${prep.whisper}% · Piper ${prep.piper}%` : "The interviewer speaks each question and listens to your answer. A one-time download of about 150 MB; it stays on your device."}</span>
            </span>
          </button>
          <button type="button" disabled={busy || downloading} onClick={begin(false)} className="flex w-full items-start gap-4 border border-line bg-surface p-6 text-left text-ink transition-colors duration-fast hover:bg-tint disabled:opacity-70">
            <span className="grid size-12 shrink-0 place-items-center bg-tint"><Keyboard size={24} aria-hidden className="text-brand-strong" /></span>
            <span className="flex flex-col gap-1"><span className="font-display text-[22px] leading-7">Type my answers</span><span className="text-[14px] leading-6 text-muted">Nothing to download. You can turn voice on later.</span></span>
          </button>
          <p className="flex items-start gap-2 px-1 pt-2 text-[13px] leading-5 text-muted"><Lock size={14} aria-hidden className="mt-0.5 shrink-0" />Voice is handled in your browser by Whisper (listening) and Piper (speaking). Your recording is never uploaded; only the text you send is.</p>
        </section>
      </div>
    );
  }

  // ---------- In the room ----------
  const finished = state === "COMPLETED";
  const done = finished ? total : answered;
  const orb = finished ? "idle" : waiting ? "thinking" : phase === "recording" ? "listening" : phase === "speaking" ? "speaking" : phase === "transcribing" ? "thinking" : "idle";
  const status = finished ? "Interview complete"
    : phase === "preparing" ? `Getting the voice ready · Whisper ${prep.whisper}% · Piper ${prep.piper}%`
    : waiting ? (answered + (pendingAnswer ? 1 : 0) >= total ? "Wrapping up…" : "Thinking of the next question…")
    : phase === "recording" ? "Listening. Press stop when you are done."
    : phase === "transcribing" ? "Writing down what you said…"
    : phase === "speaking" ? "Speaking…" : "Your turn";
  const history = pendingAnswer ? [...turns, { role: "CANDIDATE" as const, text: pendingAnswer }] : turns;

  return (
    <div className="grid items-start gap-8 lg:grid-cols-[340px_minmax(0,1fr)]">
      <aside aria-label="Interviewer" className="relative overflow-hidden border border-line bg-surface/90 p-8 text-center lg:sticky lg:top-24">
        <div className="relative">
          <div className="iv-orb mx-auto" data-state={orb} style={{ "--level": level } as React.CSSProperties}><span /><span /><span /><AudioLines size={34} strokeWidth={1.5} /></div>
          <p className="mt-6 font-display text-[22px] text-ink">Orqestra interviewer</p>
          <p role="status" aria-live="polite" className="mt-1 min-h-6 text-[14px] text-muted">{status}</p>
          <div className="mt-6" aria-label={`Question ${Math.min(done + 1, total)} of ${total}`}>
            <div className="flex gap-1.5" aria-hidden>{Array.from({ length: total }, (_, i) => <span key={i} className={`h-1.5 flex-1 transition-colors duration-base ${i < done ? "bg-brand-strong" : i === done && !finished ? "bg-brand" : "bg-chip"}`} />)}</div>
            <p className="mt-2 text-[13px] text-muted">{finished ? `All ${total} answered` : `Question ${Math.min(done + 1, total)} of ${total}`}</p>
          </div>
          {!finished ? <button type="button" onClick={muteToggle} aria-pressed={voice} className="mx-auto mt-5 inline-flex h-10 items-center gap-2 border border-line bg-surface px-4 text-[14px] text-ink transition-colors duration-fast hover:bg-tint">{voice ? <><Volume2 size={16} aria-hidden />Voice on</> : <><VolumeX size={16} aria-hidden />Voice off</>}</button> : null}
        </div>
      </aside>

      <div className="space-y-5">
        {finished ? (
          <section className="border border-line bg-surface/90 p-8"><h2 className="font-display text-[30px] leading-9 text-ink">Thank you</h2><p className="mt-2 text-[16px] leading-7 text-ink">That was the last question. A person from the team will read your answers and be in touch.</p></section>
        ) : (
          <>
            <section aria-live="polite" className="border border-line bg-surface/90 p-8">
              {lastAi && !waiting ? (
                <>
                  <p className="font-display text-[28px] leading-9 text-ink md:text-[32px] md:leading-[42px]">{lastAi.text}</p>
                  {voice ? <button type="button" onClick={() => void say(lastAi.text)} className="mt-4 inline-flex items-center gap-2 text-[14px] text-brand-strong underline-offset-4 hover:underline"><RotateCcw size={14} aria-hidden />Hear it again</button> : null}
                </>
              ) : <p className="flex items-center gap-3 font-display text-[24px] text-muted"><LoaderCircle size={22} aria-hidden className="animate-spin" />{status}</p>}
            </section>
            <form onSubmit={(e) => { e.preventDefault(); send(); }} className="border border-line bg-surface/90 p-5">
              <label htmlFor="iv-answer" className="sr-only">Your answer</label>
              <textarea id="iv-answer" value={draft} onChange={(e) => setDraft(e.target.value)} rows={5} maxLength={ANSWER_MAX} disabled={waiting}
                onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); send(); } }}
                placeholder={voice ? "Press the microphone and speak, or type here. You can fix the text before you send it." : "Type your answer. Real examples work best."}
                className="w-full resize-y border border-line bg-white/70 px-4 py-3 text-[16px] leading-7 text-ink outline-none focus:border-brand disabled:opacity-60" />
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <button type="button" onClick={() => void toggleMic()} disabled={waiting || phase === "transcribing" || phase === "preparing"} aria-label={phase === "recording" ? "Stop recording" : "Answer by voice"}
                  className={`inline-flex h-12 items-center gap-2 px-5 text-[15px] font-medium text-white transition-colors duration-fast disabled:opacity-50 ${phase === "recording" ? "bg-danger hover:opacity-90" : "bg-brand-strong hover:bg-action-hover"}`}>
                  {phase === "recording" ? <><Square size={16} aria-hidden fill="currentColor" />Stop</> : phase === "transcribing" || phase === "preparing" ? <><LoaderCircle size={18} aria-hidden className="animate-spin" />{phase === "preparing" ? "Getting ready" : "Writing it down"}</> : <><Mic size={18} aria-hidden />Answer by voice</>}
                </button>
                {phase === "recording" ? <span aria-hidden className="flex h-8 items-center gap-1">{Array.from({ length: 14 }, (_, i) => <i key={i} className="block w-1 bg-danger transition-[height] duration-100" style={{ height: `${6 + Math.round(level * (10 + ((i * 7) % 16)))}px` }} />)}</span> : null}
                <button type="submit" disabled={waiting || !draft.trim() || phase === "recording"} className="ml-auto inline-flex h-12 items-center gap-2 bg-action px-6 text-[15px] font-medium text-on-action hover:bg-action-hover disabled:bg-chip disabled:text-muted"><Send size={16} aria-hidden />Send answer</button>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-x-4 text-[12px] text-muted"><span>Ctrl or ⌘ + Enter to send</span><span className="ml-auto tabular-nums">{draft.length.toLocaleString("en-US")} / {ANSWER_MAX.toLocaleString("en-US")}</span></div>
              {error ? <p role="alert" className="mt-3 text-[14px] text-danger">{error}</p> : null}
            </form>
          </>
        )}
        {history.length > 0 ? (
          <details className="border border-line bg-surface/70" open={finished}>
            <summary className="cursor-pointer px-5 py-3 text-[14px] text-ink">Conversation so far</summary>
            <ol className="space-y-4 border-t border-line px-5 py-5" aria-label="Interview conversation">
              {history.map((t, i) => t.role === "AI"
                ? <li key={i} className="max-w-[90%]"><p className="mb-1 text-[12px] text-muted">Interviewer</p><p className="whitespace-pre-wrap break-words border border-line bg-white/80 px-4 py-3 text-[15px] leading-7 text-ink">{t.text}</p></li>
                : <li key={i} className="ml-auto max-w-[90%]"><p className="mb-1 text-right text-[12px] text-muted">You</p><p className="whitespace-pre-wrap break-words bg-tint px-4 py-3 text-[15px] leading-7 text-ink">{t.text}</p></li>)}
            </ol>
          </details>
        ) : null}
      </div>
    </div>
  );
}
