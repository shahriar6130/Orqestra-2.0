import { describe, expect, it, vi } from "vitest";
import { createAnthropicProvider } from "./providers/anthropic";
import { createHttpProvider } from "./providers/http";
import { providerFor } from "./providers";
import { mockCompile, mockDraftCriteria, mockEvaluate, mockProvider } from "./providers/mock";
import { HANDOVER_SPEC, LATE_SPEC, LEAVE_CHASER_SPEC } from "./providers/fixtures";
import { DraftCriteriaOut, EvaluateOut } from "./schemas";
import type { ProviderCall } from "./providers/types";

const call = (over: Partial<ProviderCall> = {}): ProviderCall => ({
  task: "evaluate",
  system: "SYS",
  user: '{"a":1}',
  model: "m-1",
  timeoutMs: 1234,
  temperature: 0,
  ...over,
});

const okFetch = (json: unknown, status = 200) =>
  vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => new Response(JSON.stringify(json), { status }));

describe("http provider (AI-04)", () => {
  it("posts temperature 0, a JSON response format, both messages and an abort signal", async () => {
    const f = okFetch({ choices: [{ message: { content: "{}" } }], usage: { prompt_tokens: 7, completion_tokens: 3 } });
    const res = await createHttpProvider({ baseUrl: "https://llm.example/v1/", token: "tok" }, f as never)(call());
    const [url, init] = f.mock.calls[0];
    expect(url).toBe("https://llm.example/v1/chat/completions");
    expect(init?.method).toBe("POST");
    expect((init?.headers as Record<string, string>).authorization).toBe("Bearer tok");
    const body = JSON.parse(init?.body as string);
    expect(body).toEqual({
      model: "m-1",
      temperature: 0,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: "SYS" },
        { role: "user", content: '{"a":1}' },
      ],
    });
    expect(init?.signal).toBeInstanceOf(AbortSignal);
    expect(res).toEqual({ text: "{}", tokensIn: 7, tokensOut: 3 });
  });

  it("sends no authorization header without a token and fails on a bad status or empty reply", async () => {
    const f = okFetch({ choices: [{ message: { content: "{}" } }] });
    await createHttpProvider({ baseUrl: "http://x" }, f as never)(call());
    expect((f.mock.calls[0][1]?.headers as Record<string, string>).authorization).toBeUndefined();
    await expect(createHttpProvider({ baseUrl: "http://x" }, okFetch({}, 500) as never)(call())).rejects.toThrow("provider status 500");
    await expect(createHttpProvider({ baseUrl: "http://x" }, okFetch({ choices: [] }) as never)(call())).rejects.toThrow();
  });

  it("aborts after the timeout", async () => {
    const hang = vi.fn(
      (_u: unknown, init?: RequestInit) =>
        new Promise<Response>((_, reject) => {
          init?.signal?.addEventListener("abort", () => reject(new Error("aborted")));
        }),
    );
    await expect(createHttpProvider({ baseUrl: "http://x" }, hang as never)(call({ timeoutMs: 20 }))).rejects.toThrow();
  });
});

describe("anthropic provider (AI-05)", () => {
  it("posts to the messages endpoint with headers, temperature 0, system and user", async () => {
    const f = okFetch({ content: [{ type: "text", text: "{}" }], usage: { input_tokens: 5, output_tokens: 2 } });
    const res = await createAnthropicProvider(
      { apiKey: "k", baseUrl: "https://api.anthropic.com/v1", maxTokens: 999 },
      f as never,
    )(call());
    const [url, init] = f.mock.calls[0];
    expect(url).toBe("https://api.anthropic.com/v1/messages");
    const h = init?.headers as Record<string, string>;
    expect(h["x-api-key"]).toBe("k");
    expect(h["anthropic-version"]).toBe("2023-06-01");
    expect(JSON.parse(init?.body as string)).toEqual({
      model: "m-1",
      max_tokens: 999,
      temperature: 0,
      system: "SYS",
      messages: [{ role: "user", content: '{"a":1}' }],
    });
    expect(init?.signal).toBeInstanceOf(AbortSignal);
    expect(res).toEqual({ text: "{}", tokensIn: 5, tokensOut: 2 });
  });
  it("fails on a bad status", async () => {
    await expect(
      createAnthropicProvider({ apiKey: "k", baseUrl: "http://x", maxTokens: 1 }, okFetch({}, 429) as never)(call()),
    ).rejects.toThrow("provider status 429");
  });
});

describe("providerFor (AI-03)", () => {
  it("defaults to the mock and needs no env", async () => {
    const p = providerFor({});
    const r = await p(call({ task: "draft-criteria", user: JSON.stringify({ jobTitle: "Cook", description: "" }) }));
    expect(DraftCriteriaOut.safeParse(JSON.parse(r.text)).success).toBe(true);
  });
  it("http needs AI_SERVICE_URL; ollama defaults to the local base URL", async () => {
    expect(() => providerFor({ AI_PROVIDER: "http" })).toThrow(/AI_SERVICE_URL/);
    const f = okFetch({ choices: [{ message: { content: "{}" } }] });
    await providerFor({ AI_PROVIDER: "ollama" }, f as never)(call());
    expect(f.mock.calls[0][0]).toBe("http://localhost:11434/v1/chat/completions");
  });
  it("requests reduced reasoning only for Ollama agent compilation, evidence checks and chat", async () => {
    const f = okFetch({ choices: [{ message: { content: "{}" } }] });
    const ollama = providerFor({ AI_PROVIDER: "ollama" }, f as never);
    await ollama(call({ task: "compile-agent" }));
    expect(JSON.parse(f.mock.calls[0][1]?.body as string).reasoning_effort).toBe("none");
    await ollama(call({ task: "evaluate" }));
    expect(JSON.parse(f.mock.calls[1][1]?.body as string).reasoning_effort).toBe("none");
    await providerFor({ AI_PROVIDER: "http", AI_SERVICE_URL: "http://x" }, f as never)(call({ task: "compile-agent" }));
    expect(JSON.parse(f.mock.calls[2][1]?.body as string).reasoning_effort).toBeUndefined();
    await ollama(call({ task: "assistant" }));
    expect(JSON.parse(f.mock.calls[3][1]?.body as string).reasoning_effort).toBe("none");
    await ollama(call({ task: "interview-turn" }));
    expect(JSON.parse(f.mock.calls[4][1]?.body as string).reasoning_effort).toBeUndefined();
  });
  it("anthropic needs a key, defaults to the Anthropic URL and reads max tokens from env", async () => {
    expect(() => providerFor({ AI_PROVIDER: "anthropic" })).toThrow(/AI_SERVICE_TOKEN/);
    const f = okFetch({ content: [{ type: "text", text: "{}" }] });
    await providerFor({ AI_PROVIDER: "anthropic", AI_SERVICE_TOKEN: "k", AI_MAX_TOKENS: "321" }, f as never)(call());
    expect(f.mock.calls[0][0]).toBe("https://api.anthropic.com/v1/messages");
    expect(JSON.parse(f.mock.calls[0][1]?.body as string).max_tokens).toBe(321);
  });
  it("rejects an unknown provider", () => {
    expect(() => providerFor({ AI_PROVIDER: "nope" })).toThrow(/unknown/);
  });
});

describe("mock compile-agent keywords (AI-07)", () => {
  it("handover returns the handover checker", () => {
    expect(mockCompile("Warn me about open HANDOVER tasks").spec).toEqual(HANDOVER_SPEC);
  });
  it("late returns the late-arrival spec", () => {
    expect(mockCompile("Who came in late today?").spec).toEqual(LATE_SPEC);
  });
  it("pending plus leave returns the leave chaser", () => {
    expect(mockCompile("Chase pending leave requests").spec).toEqual(LEAVE_CHASER_SPEC);
  });
  it.each([
    ["Show everyone's salary every month", /Pay/],
    ["Tell me who is on pay level 3", /Pay/],
    ["Email the late list to boss@gmail.com", /outside/],
  ])("%s returns spec null with the reason in unsupported", (req, why) => {
    const out = mockCompile(req);
    expect(out.spec).toBeNull();
    expect(out.unsupported.join(" ")).toMatch(why);
  });
  it("pay wins over handover keyword; unknown requests give null", () => {
    expect(mockCompile("handover and salary").spec).toBeNull();
    const out = mockCompile("Do something interesting with the team");
    expect(out.spec).toBeNull();
    expect(out.unsupported.length).toBeGreaterThan(0);
  });

  it("refuses pay and write requests even when a supported rule keyword is present", () => {
    expect(mockCompile("Every morning tell managers who arrived late and show what each person is paid.").spec).toBeNull();
    expect(mockCompile("Approve every pending leave request after two days.").spec).toBeNull();
  });
  it('does not treat "translate" or "payment-free" words as keywords', () => {
    expect(mockCompile("translate the exit workspace thoroughly").spec).toBeNull();
  });
});

describe("mock evaluate", () => {
  const resume =
    "Experience\nLed a team of five engineers at Acme from 2019 to 2022, shipping the billing service on time.\nSkills: TypeScript, PostgreSQL";
  const input = {
    jobTitle: "Backend Engineer",
    criteria: [
      { id: "c1", label: "Led a team of engineers", must: true },
      { id: "c2", label: "Has Kubernetes certification", must: false },
      { id: "c3", label: "Skills: typescript", must: false },
    ],
    sources: [{ id: "doc1", type: "resume" as const, text: resume }],
  };
  it("quotes verbatim from the source when the first three words match and says no evidence otherwise", () => {
    const out = mockEvaluate(input);
    expect(EvaluateOut.safeParse(out).success).toBe(true);
    const [c1, c2, c3] = out.criteria;
    expect(c1.supported).toBe(true);
    expect(c1.sourceId).toBe("doc1");
    expect(resume).toContain(c1.quote!);
    expect(c1.quote!.length).toBeLessThanOrEqual(120);
    expect(c1.quote).toContain("Led a team");
    expect(c2).toEqual({ id: "c2", supported: false, quote: null, sourceId: null });
    expect(c3.supported).toBe(true);
    expect(resume).toContain(c3.quote!);
    expect(out.concerns.join(" ")).toContain("No evidence found");
    expect(JSON.stringify(out)).not.toMatch(/score|rank|recommend/i);
  });
  it("is deterministic and runs through the provider interface", async () => {
    const a = await mockProvider(call({ user: JSON.stringify(input) }));
    const b = await mockProvider(call({ user: JSON.stringify(input) }));
    expect(a.text).toBe(b.text);
  });
});

describe("mock draft-criteria", () => {
  it("builds criteria from the description, split into technical and other (issue #38)", () => {
    const out = mockDraftCriteria("Accountant", "Prepare monthly tax filings in Excel. Must handle supplier calls politely.");
    expect(DraftCriteriaOut.safeParse(out).success).toBe(true);
    expect(out.criteria).toEqual([
      { label: "Prepare monthly tax filings in Excel", must: false, kind: "technical" },
      { label: "Must handle supplier calls politely", must: true, kind: "other" },
    ]);
    expect(JSON.stringify(out)).not.toMatch(/\b(age|gender|religion|marital|nationality|photo)\b/i);
  });

  it("does not repeat what the person already wrote, and does not pad", () => {
    const out = mockDraftCriteria("Accountant", "Prepare monthly tax filings in Excel.", ["Prepare monthly tax filings in Excel"]);
    expect(out.criteria).toEqual([]);
  });

  it("falls back to one title-based criterion only when there is nothing else", () => {
    expect(mockDraftCriteria("Cook", "").criteria).toHaveLength(1);
    expect(mockDraftCriteria("Cook", "", ["Cooks for 40 people"]).criteria).toHaveLength(0);
  });
});

describe("mock compile covers everyday demo requests (issue #24)", () => {
  it("builds a valid spec for each new request", async () => {
    const { AgentSpecSchema } = await import("@/lib/agent-spec");
    const { validateAgainstCatalog } = await import("@/server/agents/catalog");
    const f = await import("./providers/fixtures");
    const cases: [string, unknown][] = [
      ["report absence", f.ABSENCE_SPEC],
      ["Tell me who is away today", f.ABSENCE_SPEC],
      ["Remind people who forgot to check out", f.MISSED_CHECKOUT_SPEC],
      ["Warn managers about upcoming leave next week", f.UPCOMING_LEAVE_SPEC],
      ["Flag overdue exit tasks like laptop returns", f.OVERDUE_EXIT_TASK_SPEC],
      ["Show applications stuck in the hiring pipeline", f.STALE_APPLICATION_SPEC],
    ];
    for (const [request, expected] of cases) expect(mockCompile(request).spec, request).toEqual(expected);
    for (const spec of f.MOCK_ONLY_SPECS) {
      expect(AgentSpecSchema.safeParse(spec).success, spec.name).toBe(true);
      expect(validateAgainstCatalog(AgentSpecSchema.parse(spec)), spec.name).toEqual([]);
    }
  });
  it("explains what the demo understands when nothing matches", () => {
    const out = mockCompile("Write a poem about the office");
    expect(out.spec).toBeNull();
    expect(out.unsupported[0]).toMatch(/absence, late arrivals/);
  });
});
