/// <reference lib="webworker" />
// Whisper speech-to-text, running on the visitor's own device (WebAssembly). Audio never leaves the browser.
import { pipeline, env } from "@huggingface/transformers";

env.allowLocalModels = false;
export const WHISPER_MODEL = "onnx-community/whisper-base.en";

type Recogniser = (audio: Float32Array, options: Record<string, unknown>) => Promise<{ text: string } | { text: string }[]>;
let recogniser: Promise<Recogniser> | null = null;
const post = (message: unknown) => (self as unknown as Worker).postMessage(message);

function load(): Promise<Recogniser> {
  recogniser ??= (pipeline("automatic-speech-recognition", WHISPER_MODEL, {
    dtype: "q8", device: "wasm",
    progress_callback: (p: { status?: string; progress?: number }) => { if (p.status === "progress" && typeof p.progress === "number") post({ type: "progress", pct: Math.round(p.progress) }); },
  }) as unknown as Promise<Recogniser>).catch((e) => { recogniser = null; throw e; });
  return recogniser;
}

self.onmessage = async (event: MessageEvent<{ type: "load" } | { type: "transcribe"; id: number; audio: Float32Array }>) => {
  const msg = event.data;
  try {
    if (msg.type === "load") { await load(); post({ type: "ready" }); return; }
    const run = await load();
    const out = await run(msg.audio, { chunk_length_s: 30, stride_length_s: 5, return_timestamps: false });
    const text = (Array.isArray(out) ? out.map((o) => o.text).join(" ") : out.text).replace(/\s+/g, " ").trim();
    post({ type: "text", id: msg.id, text });
  } catch (e) {
    post({ type: "error", id: msg.type === "transcribe" ? msg.id : undefined, message: e instanceof Error ? e.message : "Speech recognition failed." });
  }
};
