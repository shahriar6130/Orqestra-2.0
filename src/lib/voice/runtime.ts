// Where Piper's speech engine finds the ONNX runtime it needs, in the browser.
// piper-tts-web ships with a hard-coded address for onnxruntime-web 1.18.0, but the runtime that is actually bundled is newer
// and asks for files that folder does not have, so the voice silently never started. The address below must name the installed
// version; runtime.test.ts fails if the two ever drift apart again.
export const ORT_VERSION = "1.31.1";
export const ORT_BASE = `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ORT_VERSION}/dist/`;
