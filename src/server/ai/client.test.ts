import { describe, expect, it } from "vitest";
import { ZodError } from "zod";
import {
  AiUnavailable,
  buildCall,
  createBreaker,
  isOverDailyCap,
  modelFor,
  runTask,
  stripFences,
  type RunDeps,
} from "./client";
import { hashInput, startOfLocalDay, type AiLogRow, type AiStore } from "./log";
import type { Provider } from "./providers/types";
import { COMPILE_AGENT_PROMPT_VERSION, PROMPTS } from "./prompts";

const SECRET = "SECRET-RESUME-TEXT-xyz";
const input = { jobTitle: SECRET, description: "d" };
const goodReply = JSON.stringify({ criteria: Array(4).fill({ label: "Does the work", must: true }) });

function fakeStore(over: { cap?: number; used?: number; tz?: string } = {}) {
  const rows: AiLogRow[] = [];
  const since: Date[] = [];
  const store: AiStore = {
    policy: async () => ({ cap: over.cap ?? 200, timezone: over.tz ?? "Asia/Dhaka" }),
    countSince: async (d) => {
      since.push(d);
      return over.used ?? rows.length;
    },
    record: async (r) => {
      rows.push(r);
    },
  };
  return { store, rows, since };
}

function clock(start = 1_000_000) {
  let t = start;
  return { now: () => t, advance: (ms: number) => (t += ms) };
}

const base = (provider: Provider, extra: Partial<RunDeps> = {}): RunDeps => ({
  provider,
  env: { AI_PROVIDER: "mock" },
  breaker: createBreaker(), // own breaker per test: the shared one would leak state between tests
  ...extra,
});

describe("runTask success path", () => {
  it("allows more time for Ollama agent compilation and evidence checks unless explicitly configured", () => {
    const env = { AI_PROVIDER: "ollama", AI_MODEL_COMPILE: "model", AI_MODEL_EVALUATE: "model" };
    expect(buildCall("compile-agent", {}, env).timeoutMs).toBe(60000);
    expect(buildCall("evaluate", {}, env).timeoutMs).toBe(60000);
    expect(buildCall("assistant", {}, env).timeoutMs).toBe(20000);
    expect(buildCall("evaluate", {}, { ...env, AI_TIMEOUT_MS: "15000" }).timeoutMs).toBe(15000);
    expect(buildCall("compile-agent", {}, { ...env, AI_TIMEOUT_MS: "15000" }).timeoutMs).toBe(15000);
  });
  it("returns the validated output and logs one row without any input text", async () => {
    const { store, rows } = fakeStore();
    const provider: Provider = async () => ({ text: "```json\n" + goodReply + "\n```", tokensIn: 11, tokensOut: 5 });
    const out = await runTask<{ criteria: unknown[] }>(
      "draft-criteria",
      input,
      base(provider, { store, env: { AI_PROVIDER: "mock", AI_MODEL_CRITERIA: "small-1" } }),
    );
    expect(out.criteria).toHaveLength(4);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      task: "draft-criteria",
      model: "small-1",
      tokensIn: 11,
      tokensOut: 5,
      schemaOk: true,
      inputHash: hashInput(input),
    });
    expect(rows[0].inputHash).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(rows[0])).not.toContain(SECRET);
  });

  it("works end to end with the default mock provider and no env", async () => {
    const { store, rows } = fakeStore();
    const out = await runTask<{ criteria: unknown[] }>("draft-criteria", { jobTitle: "Cook", description: "" }, { store, env: {} });
    expect(out.criteria).toHaveLength(1);
    expect(rows[0].model).toBe("mock");
  });
});

describe("runTask retry and failure", () => {
  it("retries once: first attempt fails, second succeeds", async () => {
    const { store, rows } = fakeStore();
    let n = 0;
    const provider: Provider = async () => {
      n += 1;
      if (n === 1) throw new Error("provider status 503");
      return { text: goodReply, tokensIn: 1, tokensOut: 1 };
    };
    await runTask("draft-criteria", input, base(provider, { store }));
    expect(n).toBe(2);
    expect(rows).toHaveLength(1);
    expect(rows[0].schemaOk).toBe(true);
  });

  it("makes exactly two attempts, then throws AiUnavailable and logs schemaOk=false without input text", async () => {
    const { store, rows } = fakeStore();
    let n = 0;
    const provider: Provider = async () => {
      n += 1;
      throw new Error("provider status 500");
    };
    await expect(runTask("draft-criteria", input, base(provider, { store }))).rejects.toBeInstanceOf(AiUnavailable);
    expect(n).toBe(2);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ schemaOk: false, error: "provider status 500" });
    expect(JSON.stringify(rows[0])).not.toContain(SECRET);
  });

  it("counts malformed JSON and schema failures as failed attempts", async () => {
    const { store, rows } = fakeStore();
    let n = 0;
    const provider: Provider = async () => {
      n += 1;
      return { text: n === 1 ? "not json at all" : '{"criteria":[]}', tokensIn: 0, tokensOut: 0 };
    };
    await expect(runTask("draft-criteria", input, base(provider, { store }))).rejects.toBeInstanceOf(AiUnavailable);
    expect(n).toBe(2);
    expect(rows[0].error).toMatch(/^schema: criteria/);
  });

  it("does not leak reply text into the log when JSON is malformed", async () => {
    const { store, rows } = fakeStore();
    const provider: Provider = async () => ({ text: `{ ${SECRET} oops`, tokensIn: 0, tokensOut: 0 });
    await expect(runTask("draft-criteria", input, base(provider, { store }))).rejects.toBeInstanceOf(AiUnavailable);
    expect(rows[0].error).toBe("reply was not valid JSON");
  });

  it("times out a hanging provider using AI_TIMEOUT_MS", async () => {
    const { store, rows } = fakeStore();
    const provider: Provider = () => new Promise(() => {});
    const t0 = Date.now();
    await expect(
      runTask("draft-criteria", input, base(provider, { store, env: { AI_PROVIDER: "mock", AI_TIMEOUT_MS: "25" } })),
    ).rejects.toBeInstanceOf(AiUnavailable);
    expect(Date.now() - t0).toBeLessThan(2000);
    expect(rows[0].error).toBe("timeout");
  });

  it("passes the timeout and temperature 0 to the provider", async () => {
    const { store } = fakeStore();
    let seen: Parameters<Provider>[0] | undefined;
    const provider: Provider = async (c) => {
      seen = c;
      return { text: goodReply, tokensIn: 0, tokensOut: 0 };
    };
    await runTask("draft-criteria", input, base(provider, { store, env: { AI_PROVIDER: "mock", AI_TIMEOUT_MS: "777" } }));
    expect(seen).toMatchObject({ timeoutMs: 777, temperature: 0, task: "draft-criteria" });
  });

  it("rejects a malformed request loudly instead of calling a model", async () => {
    const { store, rows } = fakeStore();
    let n = 0;
    const provider: Provider = async () => (n++, { text: goodReply, tokensIn: 0, tokensOut: 0 });
    await expect(runTask("compile-agent", { request: "x", catalog: {} }, base(provider, { store }))).rejects.toBeInstanceOf(ZodError);
    expect(n).toBe(0);
    expect(rows).toHaveLength(0);
  });

  it("a failing log write does not break a good answer", async () => {
    const { store } = fakeStore();
    store.record = async () => {
      throw new Error("db down");
    };
    const provider: Provider = async () => ({ text: goodReply, tokensIn: 0, tokensOut: 0 });
    await expect(runTask("draft-criteria", input, base(provider, { store }))).resolves.toBeTruthy();
  });
});

describe("circuit breaker (AI-20)", () => {
  it("opens after 5 failures in 60 s, blocks calls for 60 s, then closes", async () => {
    const c = clock();
    const breaker = createBreaker(c.now);
    const { store } = fakeStore({ used: 0 });
    let calls = 0;
    let failing = true;
    const provider: Provider = async () => {
      calls += 1;
      if (failing) throw new Error("provider status 500");
      return { text: goodReply, tokensIn: 0, tokensOut: 0 };
    };
    const deps = base(provider, { store, breaker, now: c.now });

    await expect(runTask("draft-criteria", input, deps)).rejects.toBeInstanceOf(AiUnavailable); // failures 1,2
    await expect(runTask("draft-criteria", input, deps)).rejects.toBeInstanceOf(AiUnavailable); // 3,4
    expect(breaker.isOpen()).toBe(false);
    expect(calls).toBe(4);
    await expect(runTask("draft-criteria", input, deps)).rejects.toBeInstanceOf(AiUnavailable); // 5 opens it; no retry
    expect(calls).toBe(5);
    expect(breaker.isOpen()).toBe(true);

    await expect(runTask("draft-criteria", input, deps)).rejects.toBeInstanceOf(AiUnavailable);
    expect(calls).toBe(5); // provider not touched while open

    c.advance(59_000);
    expect(breaker.isOpen()).toBe(true);
    c.advance(2_000);
    expect(breaker.isOpen()).toBe(false);
    failing = false;
    await expect(runTask("draft-criteria", input, deps)).resolves.toBeTruthy();
  });

  it("does not open when failures are spread over more than 60 s", () => {
    const c = clock();
    const b = createBreaker(c.now);
    for (let i = 0; i < 8; i += 1) {
      b.recordFailure();
      c.advance(20_000);
    }
    expect(b.isOpen()).toBe(false);
  });
});

describe("daily cap (AI-20)", () => {
  it("refuses when today's rows reach OrgPolicy.aiDailyCallCap and never calls the provider", async () => {
    const { store, rows } = fakeStore({ cap: 3, used: 3 });
    let n = 0;
    const provider: Provider = async () => (n++, { text: goodReply, tokensIn: 0, tokensOut: 0 });
    await expect(runTask("draft-criteria", input, base(provider, { store }))).rejects.toBeInstanceOf(AiUnavailable);
    expect(n).toBe(0);
    expect(rows).toHaveLength(0);
  });

  it("allows the call just under the cap", async () => {
    const { store } = fakeStore({ cap: 3, used: 2 });
    const provider: Provider = async () => ({ text: goodReply, tokensIn: 0, tokensOut: 0 });
    await expect(runTask("draft-criteria", input, base(provider, { store }))).resolves.toBeTruthy();
  });

  it("counts from the start of the local day in the policy time zone", async () => {
    const { store, since } = fakeStore({ cap: 5, used: 0 });
    // 2026-12-08 20:00 UTC is 2026-12-09 02:00 in Dhaka (UTC+6): local midnight was 18:00 UTC on the 8th.
    const now = Date.UTC(2026, 11, 8, 20, 0, 0);
    expect(await isOverDailyCap(store, () => now)).toBe(false);
    expect(since[0].toISOString()).toBe("2026-12-08T18:00:00.000Z");
    expect(startOfLocalDay(now, "UTC").toISOString()).toBe("2026-12-08T00:00:00.000Z");
    expect(startOfLocalDay(now, "Not/AZone").toISOString()).toBe("2026-12-08T00:00:00.000Z");
  });
});

describe("buildCall, models and fences", () => {
  it("uses temperature 0, the task prompt, JSON user text and the env timeout", () => {
    const c = buildCall("compile-agent", { request: "x".repeat(12), catalog: {} }, { AI_PROVIDER: "mock", AI_TIMEOUT_MS: "5000" });
    expect(c).toMatchObject({ task: "compile-agent", temperature: 0, timeoutMs: 5000, model: "mock" });
    expect(c.system).toBe(PROMPTS["compile-agent"].system);
    expect(PROMPTS["compile-agent"].version).toBe(COMPILE_AGENT_PROMPT_VERSION);
    expect(buildCall("evaluate", {}, {}).timeoutMs).toBe(20000);
  });

  it("takes model names from the environment per task and refuses to guess for real providers", () => {
    const env = { AI_PROVIDER: "http", AI_MODEL_COMPILE: "a", AI_MODEL_EVALUATE: "b", AI_MODEL_CRITERIA: "c" };
    expect(modelFor("compile-agent", env)).toBe("a");
    expect(modelFor("evaluate", env)).toBe("b");
    expect(modelFor("draft-criteria", env)).toBe("c");
    expect(modelFor("evaluate", { ...env, AI_MODEL_EVALUATE: "other" })).toBe("other");
    expect(() => modelFor("evaluate", { AI_PROVIDER: "http" })).toThrow(/AI_MODEL_EVALUATE/);
  });

  it("strips code fences and surrounding prose", () => {
    expect(stripFences('```json\n{"a":1}\n```')).toBe('{"a":1}');
    expect(stripFences('Here you go: {"a":1} done')).toBe('{"a":1}');
    expect(stripFences('  {"a":1}  ')).toBe('{"a":1}');
  });
});
