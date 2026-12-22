import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ORT_BASE, ORT_VERSION } from "./runtime";

// The runtime Piper bundles is the onnxruntime-web nested inside it, or the top-level one when it is not nested.
const modules = path.join(process.cwd(), "node_modules");
const version = (dir: string) => JSON.parse(readFileSync(path.join(dir, "package.json"), "utf8")).version as string;
const nested = path.join(modules, "@mintplex-labs/piper-tts-web/node_modules/onnxruntime-web");
const bundled = existsSync(nested) ? nested : path.join(modules, "onnxruntime-web");

describe("Piper's ONNX runtime address", () => {
  it("names exactly the onnxruntime-web version Piper bundles", () => {
    expect(ORT_VERSION).toBe(version(bundled));
  });
  it("is a versioned jsDelivr directory ending in a slash", () => {
    expect(ORT_BASE).toBe(`https://cdn.jsdelivr.net/npm/onnxruntime-web@${ORT_VERSION}/dist/`);
    expect(ORT_BASE).not.toContain("1.18.0");
  });
});
