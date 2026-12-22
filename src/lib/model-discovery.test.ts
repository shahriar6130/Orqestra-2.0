import { describe, expect, it } from "vitest";
import { modelBase, modelIds } from "./model-discovery";
import { modelServiceToken, trustedModelService } from "./trusted-model-service";
import { parseDatabaseUrl } from "@/server/office-bootstrap";

describe("first-run connection boundaries", () => {
  it("accepts mixed-case local database names without requiring a configured URL", () => {
    const url = "postgresql://operator@localhost:5432/Mixed_Case_Office";
    expect(parseDatabaseUrl(url)).toBe(url);
  });
  it.each(["postgresql://operator@localhost/template1", "postgresql://operator@office.example/Office?host=other", "postgresql://operator@localhost/Office?host=other", "https://localhost/Office"])("rejects %s", (url) => {
    expect(parseDatabaseUrl(url)).toBeNull();
  });
  it("normalises API bases and returns unique selectable model IDs", () => {
    expect(modelBase("http://127.0.0.1:11434/")?.href).toBe("http://127.0.0.1:11434/v1");
    expect(modelIds({ data: [{ id: "second" }, { id: "first" }, { id: "second" }, { id: 3 }] })).toEqual(["first", "second"]);
  });
  it("never sends a provider key to an entered service without the configured provider and base match", () => {
    const env = { AI_PROVIDER: "http", AI_SERVICE_URL: "https://ai.example.test/v1", AI_SERVICE_TOKEN: "test-token" };
    expect(modelServiceToken(modelBase(env.AI_SERVICE_URL)!, "http", env)).toBe("test-token");
    expect(modelServiceToken(modelBase(env.AI_SERVICE_URL)!, "anthropic", env)).toBeUndefined();
    expect(modelServiceToken(modelBase("https://api.openai.com/v1")!, "http", env)).toBeUndefined();
    expect(trustedModelService(modelBase("http://169.254.169.254/v1")!, "http", env)).toBe(false);
  });
});

import { inferProvider } from "./model-discovery";
describe("inferProvider", () => {
  it("picks the adapter from the address", () => {
    expect(inferProvider("https://api.anthropic.com/v1")).toBe("anthropic");
    expect(inferProvider("http://localhost:11434")).toBe("ollama");
    expect(inferProvider("https://api.openai.com/v1")).toBe("http");
    expect(inferProvider("https://openrouter.ai/api/v1")).toBe("http");
    expect(inferProvider("")).toBe("http");
  });
});
