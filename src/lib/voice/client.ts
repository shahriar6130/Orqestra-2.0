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

/** Speaks the text with Piper. Falls back to the browser's own voice if Piper cannot run. Resolves when finished or stopped. */
export async function speak(text: string, opts: { onStart?: () => void } = {}): Promise<void> {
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
    await new Promise<void>((resolve) => {
      stopSpeaking = () => { cancelled = true; resolve(); };
      audio.onended = () => resolve(); audio.onerror = () => resolve();
      audio.play().then(() => opts.onStart?.(), () => resolve());
    });
    if (playerUrl === url) { URL.revokeObjectURL(url); playerUrl = null; player = null; }
  } catch {
    if (cancelled || !("speechSynthesis" in window)) return;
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
