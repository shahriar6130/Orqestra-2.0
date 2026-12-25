import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ local: vi.fn(), complete: vi.fn(), hit: vi.fn(), list: vi.fn(), chat: vi.fn() }));
vi.mock("@/server/office-bootstrap", () => ({ isLocalSetup: m.local, isLoopback: (h: string) => ["localhost", "127.0.0.1", "[::1]"].includes(h) }));
vi.mock("@/server/org/setup", () => ({ isSetupComplete: m.complete }));
vi.mock("@/server/throttle", () => ({ actionIp: async () => "1.2.3.4", ipKey: (x: string) => x, heavyActionThrottle: { hit: m.hit } }));
vi.mock("@/server/ai-tools", () => ({ listModels: m.list, testChat: m.chat }));

import { discoverSetupModels, setupAiSettings, testSetupAi } from "./model-actions";

beforeEach(() => {
  vi.resetAllMocks(); vi.unstubAllEnvs();
  m.complete.mockResolvedValue(false); m.hit.mockReturnValue({ allowed: true }); m.local.mockResolvedValue(true);
  m.list.mockResolvedValue({ ok: true, detail: "2 models available.", models: ["a", "b"] });
  m.chat.mockResolvedValue({ ok: true, detail: "a answered in 0.4 s (12 tokens)." });
});

describe("setup AI step: local and cloud", () => {
  it("accepts a cloud address with a key and a model on this computer's setup", async () => {
    const r = await setupAiSettings({ provider: "http", url: "https://api.openai.com/v1", token: " sk-test-1234567890 ", model: "gpt-4o-mini" });
    expect(r).toMatchObject({ settings: { provider: "http", url: "https://api.openai.com/v1", token: "sk-test-1234567890", model: "gpt-4o-mini" } });
  });
  it("accepts a bare Ollama address and gives it the /v1 base", async () => {
    expect(await setupAiSettings({ provider: "ollama", url: "http://localhost:11434", model: "llama3" })).toMatchObject({ settings: { provider: "ollama", url: "http://localhost:11434/v1", model: "llama3" } });
  });
  it("lets Anthropic and Ollama leave the address empty, but not an OpenAI-compatible service", async () => {
    expect(await setupAiSettings({ provider: "anthropic", url: "", token: "sk-ant-1234567890", model: "claude-sonnet" })).toMatchObject({ settings: { provider: "anthropic", url: "" } });
    expect(await setupAiSettings({ provider: "http", url: "", model: "x" })).toMatchObject({ error: expect.stringMatching(/service address/i) });
  });
  it("refuses a key inside the address, and an unknown service", async () => {
    expect(await setupAiSettings({ provider: "http", url: "https://u:p@host/v1", model: "x" })).toHaveProperty("error");
    expect(await setupAiSettings({ provider: "http", url: "https://host/v1?key=abc", model: "x" })).toHaveProperty("error");
    expect(await setupAiSettings({ provider: "weird", url: "https://host/v1", model: "x" })).toHaveProperty("error");
  });
  it("on an online server, refuses localhost (it is not the visitor's computer)", async () => {
    m.local.mockResolvedValue(false); vi.stubEnv("SETUP_KEY", "k");
    expect(await setupAiSettings({ provider: "ollama", url: "http://localhost:11434", model: "x" })).toMatchObject({ error: expect.stringMatching(/cannot reach an AI service running on your computer/) });
    expect(await setupAiSettings({ provider: "http", url: "https://api.groq.com/openai/v1", token: "gsk-test-1234567890", model: "x" })).toHaveProperty("settings");
  });
  it("on a server open to anyone with no setup key, only the configured service is allowed", async () => {
    m.local.mockResolvedValue(false); vi.stubEnv("SETUP_KEY", ""); vi.stubEnv("VERCEL", "");
    expect(await setupAiSettings({ provider: "http", url: "https://evil.example/v1", model: "x" })).toMatchObject({ error: expect.stringMatching(/only use the AI service it was set up with/) });
    expect(await setupAiSettings({ provider: "http", url: "https://api.openai.com/v1", model: "x" })).toHaveProperty("settings");
  });
});

describe("listing and testing", () => {
  it("lists models through the shared tools", async () => {
    expect(await discoverSetupModels({ provider: "http", url: "https://api.openai.com/v1", token: "sk-test-1234567890" })).toEqual({ ok: "2 models available.", models: ["a", "b"] });
    expect(m.list.mock.calls[0][0]).toMatchObject({ token: "sk-test-1234567890" });
  });
  it("tests a chat round trip, and asks for a model first", async () => {
    expect(await testSetupAi({ provider: "http", url: "https://api.openai.com/v1", token: "sk-test-1234567890", model: "gpt-4o-mini" })).toEqual({ ok: "a answered in 0.4 s (12 tokens).", models: undefined });
    expect(await testSetupAi({ provider: "http", url: "https://api.openai.com/v1", model: "" })).toMatchObject({ error: expect.stringMatching(/model first/) });
  });
  it("passes on the service's own error and never the key", async () => {
    m.list.mockResolvedValue({ ok: false, detail: "The service rejected the key (HTTP 401)." });
    const r = await discoverSetupModels({ provider: "http", url: "https://api.openai.com/v1", token: "sk-secret-0000000000" });
    expect(r).toEqual({ error: "The service rejected the key (HTTP 401)." });
    expect(JSON.stringify(r)).not.toContain("sk-secret");
  });
  it("stops after setup is complete and when throttled", async () => {
    m.complete.mockResolvedValue(true);
    expect((await discoverSetupModels({ provider: "http", url: "https://api.openai.com/v1" })).error).toMatch(/already complete/);
    m.complete.mockResolvedValue(false); m.hit.mockReturnValue({ allowed: false });
    expect((await discoverSetupModels({ provider: "http", url: "https://api.openai.com/v1" })).error).toMatch(/Too many/);
  });
});
