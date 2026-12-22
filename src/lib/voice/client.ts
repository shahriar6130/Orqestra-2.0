// Browser side of the interview voice: Whisper listens, Piper speaks. Both run on the visitor's device.
// Nothing here is imported on the server; the workers are created only when someone chooses voice.

type Pending = { resolve: (v: never) => void; reject: (e: Error) => void };
export type VoiceStage = "whisper" | "piper";

let whisper: Worker | null = null;
let piper: Worker | null = null;
let seq = 0;
const waiting = new Map<number, Pending>();
const listeners = new Set<(stage: VoiceStage, pct: number) => void>();
const ready = { whisper: false, piper: false };

export const onVoiceProgress = (fn: (stage: VoiceStage, pct: number) => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };

function boot(stage: VoiceStage): Worker {
  const existing = stage === "whisper" ? whisper : piper;
  if (existing) return existing;
  const worker = stage === "whisper"
    ? new Worker(new URL("./whisper.worker.ts", import.meta.url), { type: "module" })
    : new Worker(new URL("./piper.worker.ts", import.meta.url), { type: "module" });
  worker.onmessage = (e: MessageEvent<{ type: string; id?: number; pct?: number; text?: string; wav?: Blob; message?: string }>) => {
    const m = e.data;
    if (m.type === "progress") { listeners.forEach((fn) => fn(stage, m.pct ?? 0)); return; }
    if (m.type === "ready") { ready[stage] = true; const p = waiting.get(-(stage === "whisper" ? 1 : 2)); waiting.delete(-(stage === "whisper" ? 1 : 2)); p?.resolve(undefined as never); return; }
    const key = m.id ?? -(stage === "whisper" ? 1 : 2);
    const p = waiting.get(key); waiting.delete(key);
    if (!p) return;
    if (m.type === "error") p.reject(new Error(m.message ?? "Voice failed."));
    else p.resolve((m.type === "text" ? m.text : m.wav) as never);
  };
  worker.onerror = () => { for (const [k, p] of waiting) { waiting.delete(k); p.reject(new Error("The voice engine could not start in this browser.")); } };
  if (stage === "whisper") whisper = worker; else piper = worker;
  return worker;
}

/** Downloads (once) and warms the model. Resolves when the engine is ready. */
export function prepareVoice(stage: VoiceStage): Promise<void> {
  if (ready[stage]) return Promise.resolve();
  const worker = boot(stage);
  const key = -(stage === "whisper" ? 1 : 2);
  return new Promise<void>((resolve, reject) => { waiting.set(key, { resolve: resolve as never, reject }); worker.postMessage({ type: "load" }); });
}

/** Turns a recording into 16 kHz mono samples, which is what Whisper reads. */
async function toSamples(blob: Blob): Promise<Float32Array> {
  const ctx = new AudioContext({ sampleRate: 16000 });
  try { return (await ctx.decodeAudioData(await blob.arrayBuffer())).getChannelData(0); } finally { void ctx.close(); }
}

export async function transcribe(blob: Blob): Promise<string> {
  const worker = boot("whisper");
  const audio = await toSamples(blob);
  if (audio.length < 8000) return ""; // under half a second: nothing was said
  const id = ++seq;
  return new Promise<string>((resolve, reject) => { waiting.set(id, { resolve: resolve as never, reject }); worker.postMessage({ type: "transcribe", id, audio }, [audio.buffer]); });
}

let player: HTMLAudioElement | null = null;
let playerUrl: string | null = null;
let stopSpeaking: (() => void) | null = null;

export function stopSpeech(): void {
  stopSpeaking?.(); stopSpeaking = null;
  if (typeof window !== "undefined") window.speechSynthesis?.cancel();
  if (player) { player.pause(); player = null; }
  if (playerUrl) { URL.revokeObjectURL(playerUrl); playerUrl = null; }
}

/**
 * Reports how loud a playing voice is (0..1) about fifteen times a second, so the screen can move with it.
 * Routing audio through Web Audio is only safe when the context is running (a suspended one would silence the voice),
 * so this gives up, and leaves playback untouched, when it cannot start one.
 */
async function meterVoice(audio: HTMLAudioElement, onLevel: (level: number) => void): Promise<{ stop: () => void } | null> {
  try {
    const ctx = new AudioContext();
    if (ctx.state !== "running") await Promise.race([ctx.resume().catch(() => {}), new Promise((r) => window.setTimeout(r, 300))]);
    if (ctx.state !== "running") { void ctx.close(); return null; }
    const analyser = ctx.createAnalyser(); analyser.fftSize = 512;
    const source = ctx.createMediaElementSource(audio);
    source.connect(analyser); analyser.connect(ctx.destination);
    const data = new Uint8Array(analyser.fftSize);
    const timer = window.setInterval(() => {
      analyser.getByteTimeDomainData(data);
      let sum = 0; for (const v of data) { const x = (v - 128) / 128; sum += x * x; }
      onLevel(Math.min(1, Math.sqrt(sum / data.length) * 4.5));
    }, 65);
    return { stop: () => { window.clearInterval(timer); onLevel(0); void ctx.close(); } };
  } catch { return null; }
}

/** Speaks the text with Piper. Falls back to the browser's own voice if Piper cannot run. Resolves when finished or stopped. `onLevel` only fires for Piper, whose audio can be measured. */
export async function speak(text: string, opts: { onStart?: () => void; onLevel?: (level: number) => void } = {}): Promise<void> {
  stopSpeech();
  let cancelled = false;
  stopSpeaking = () => { cancelled = true; };
  try {
    const worker = boot("piper");
    const id = ++seq;
    const wav = await new Promise<Blob>((resolve, reject) => { waiting.set(id, { resolve: resolve as never, reject }); worker.postMessage({ type: "speak", id, text }); });
    if (cancelled) return;
    const url = URL.createObjectURL(wav);
    const audio = new Audio(url);
    player = audio; playerUrl = url;
    const meter = opts.onLevel ? await meterVoice(audio, opts.onLevel) : null;
    if (cancelled) { meter?.stop(); return; }
    await new Promise<void>((resolve) => {
      stopSpeaking = () => { cancelled = true; resolve(); };
      audio.onended = () => resolve(); audio.onerror = () => resolve();
      audio.play().then(() => opts.onStart?.(), () => resolve());
    });
    meter?.stop();
    if (playerUrl === url) { URL.revokeObjectURL(url); playerUrl = null; player = null; }
  } catch (error) {
    if (cancelled || !("speechSynthesis" in window)) return;
    console.warn("Piper could not speak; using the browser's own voice instead.", error);
    await new Promise<void>((resolve) => {
      const u = new SpeechSynthesisUtterance(text);
      u.onstart = () => opts.onStart?.(); u.onend = () => resolve(); u.onerror = () => resolve();
      stopSpeaking = () => { cancelled = true; window.speechSynthesis.cancel(); resolve(); };
      window.speechSynthesis.speak(u);
    });
  }
}

export type Recording = { stop: () => Promise<Blob>; cancel: () => void };

/** Starts the microphone. `onLevel` gets 0..1 about ten times a second for the live meter. */
export async function startRecording(onLevel: (level: number) => void): Promise<Recording> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  const recorder = new MediaRecorder(stream);
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  const ctx = new AudioContext();
  const analyser = ctx.createAnalyser(); analyser.fftSize = 512;
  ctx.createMediaStreamSource(stream).connect(analyser);
  const data = new Uint8Array(analyser.fftSize);
  const meter = window.setInterval(() => {
    analyser.getByteTimeDomainData(data);
    let peak = 0; for (const v of data) peak = Math.max(peak, Math.abs(v - 128));
    onLevel(Math.min(1, peak / 64));
  }, 90);
  const release = () => { window.clearInterval(meter); stream.getTracks().forEach((t) => t.stop()); void ctx.close(); onLevel(0); };
  recorder.start();
  return {
    stop: () => new Promise<Blob>((resolve) => { recorder.onstop = () => { release(); resolve(new Blob(chunks, { type: recorder.mimeType || "audio/webm" })); }; recorder.stop(); }),
    cancel: () => { recorder.onstop = null; if (recorder.state !== "inactive") recorder.stop(); release(); },
  };
}
