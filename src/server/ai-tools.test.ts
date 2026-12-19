import { describe, expect, it, vi } from "vitest";
import { AiSettingsSchema, aiSettingsEnv, publicAiSettings } from "./ai-settings";
import { listModels, testChat, testEmbedding } from "./ai-tools";

const base = AiSettingsSchema.parse({ provider: "http", url: "https://llm.example.com/v1", token: "sk-secret", model: "gpt-x", embeddingModel: "embed-x" });
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

describe("AI settings", () => {
  it("needs a model and, for a generic service, an address", () => {
    expect(AiSettingsSchema.safeParse({ provider: "http", url: "", model: "m" }).success).toBe(false);
    expect(AiSettingsSchema.safeParse({ provider: "http", url: "https://a.b/v1", model: "" }).success).toBe(false);
    expect(AiSettingsSchema.safeParse({ provider: "ollama", url: "", model: "llama3" }).success).toBe(true);
    expect(AiSettingsSchema.safeParse({ provider: "http", url: "https://u:p@a.b/v1", model: "m" }).success).toBe(false);
    expect(AiSettingsSchema.safeParse({ provider: "mock" }).success).toBe(true);
  });
  it("never exposes keys to the browser", () => {
    const shown = JSON.stringify(publicAiSettings(base));
    expect(shown).not.toContain("sk-secret");
    expect(publicAiSettings(base)?.hasToken).toBe(true);
  });
  it("maps to the environment the AI runtime reads", () => {
    const env = aiSettingsEnv({ AI_PROVIDER: "mock" }, base)!;
    expect(env).toMatchObject({ AI_PROVIDER: "http", AI_SERVICE_URL: "https://llm.example.com/v1", AI_SERVICE_TOKEN: "sk-secret", AI_MODEL_EVALUATE: "gpt-x", AI_TIMEOUT_MS: "20000" });
    expect(aiSettingsEnv({}, null)).toBeNull();
  });
});

describe("AI tools", () => {
  it("lists models and sends the key as a bearer token", async () => {
    const f = vi.fn().mockResolvedValue(json({ data: [{ id: "b" }, { id: "a" }] }));
    const r = await listModels(base, f as unknown as typeof fetch);
    expect(r).toMatchObject({ ok: true, models: ["a", "b"] });
    expect((f.mock.calls[0][1].headers as Headers).get("authorization")).toBe("Bearer sk-secret");
  });
  it("explains a rejected key without echoing it", async () => {
    const r = await listModels(base, (async () => json({}, 401)) as unknown as typeof fetch);
    expect(r.ok).toBe(false); expect(r.detail).toMatch(/rejected the key/); expect(r.detail).not.toContain("sk-secret");
  });
  it("runs a real chat round trip through the provider", async () => {
    const f = vi.fn().mockResolvedValue(json({ choices: [{ message: { content: '{"ok":true}' } }], usage: { prompt_tokens: 5, completion_tokens: 3 } }));
    const r = await testChat(base, f as unknown as typeof fetch);
    expect(r.ok).toBe(true); expect(r.detail).toMatch(/gpt-x answered/);
    expect(f.mock.calls[0][0]).toBe("https://llm.example.com/v1/chat/completions");
  });
  it("treats a bare address like http://localhost:11434/ as the /v1 API base", async () => {
    const f = vi.fn().mockResolvedValue(json({ choices: [{ message: { content: "{}" } }] }));
    await testChat({ ...base, provider: "ollama", url: "http://localhost:11434/", token: undefined }, f as unknown as typeof fetch);
    expect(f.mock.calls[0][0]).toBe("http://localhost:11434/v1/chat/completions");
    expect(aiSettingsEnv({}, { ...base, url: "http://localhost:11434/" })!.AI_SERVICE_URL).toBe("http://localhost:11434/v1");
  });
  it("reports a wrong model or address", async () => {
    expect((await testChat(base, (async () => json({}, 404)) as unknown as typeof fetch)).detail).toMatch(/404/);
  });
  it("tests embeddings and reports the vector size", async () => {
    const f = vi.fn().mockResolvedValue(json({ data: [{ embedding: [0.1, 0.2, 0.3] }] }));
    const r = await testEmbedding(base, f as unknown as typeof fetch);
    expect(r).toMatchObject({ ok: true }); expect(r.detail).toMatch(/3-dimension/);
    expect(String(f.mock.calls[0][0])).toBe("https://llm.example.com/v1/embeddings");
  });
  it("does not send the chat key to a different embedding service", async () => {
    const f = vi.fn().mockResolvedValue(json({ data: [{ embedding: [1] }] }));
    await testEmbedding({ ...base, embeddingUrl: "https://other.example.org/v1" }, f as unknown as typeof fetch);
    expect((f.mock.calls[0][1].headers as Headers).get("authorization")).toBeNull();
  });
  it("asks for an embedding address when the chat service is Anthropic", async () => {
    const r = await testEmbedding({ ...base, provider: "anthropic", url: "" }, (async () => json({})) as unknown as typeof fetch);
    expect(r.ok).toBe(false); expect(r.detail).toMatch(/no embeddings/);
  });
});
