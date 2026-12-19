/// <reference lib="webworker" />
// Piper text-to-speech, running on the visitor's own device (ONNX + WebAssembly). The voice is downloaded once and cached.
import * as tts from "@mintplex-labs/piper-tts-web";

export const PIPER_VOICE = "en_US-hfc_female-medium";
const post = (message: unknown) => (self as unknown as Worker).postMessage(message);
let prepared: Promise<void> | null = null;

function prepare(): Promise<void> {
  prepared ??= tts.download(PIPER_VOICE, (p: { loaded: number; total: number }) => { if (p.total) post({ type: "progress", pct: Math.round((p.loaded * 100) / p.total) }); })
    .then(() => undefined).catch((e) => { prepared = null; throw e; });
  return prepared;
}

self.onmessage = async (event: MessageEvent<{ type: "load" } | { type: "speak"; id: number; text: string }>) => {
  const msg = event.data;
  try {
    await prepare();
    if (msg.type === "load") { post({ type: "ready" }); return; }
    const wav = await tts.predict({ text: msg.text, voiceId: PIPER_VOICE });
    post({ type: "audio", id: msg.id, wav });
  } catch (e) {
    post({ type: "error", id: msg.type === "speak" ? msg.id : undefined, message: e instanceof Error ? e.message : "Speech failed." });
  }
};
