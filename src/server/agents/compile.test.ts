import { mockCompile } from "@/server/ai/providers/mock";
import { describe, expect, it, vi } from "vitest";
import { AgentSpecSchema } from "@/lib/agent-spec";
import { createBreaker, runTask } from "@/server/ai/client";
import type { AiLogRow, AiStore } from "@/server/ai/log";
import { COMPILE_AGENT_PROMPT_VERSION, COMPILE_AGENT_SYSTEM_PROMPT } from "@/server/ai/prompts/compile-agent-v3";
import { PROMPTS } from "@/server/ai/prompts";
import { COMPILE_EXAMPLES, HANDOVER_SPEC, LATE_SPEC, LEAVE_CHASER_SPEC } from "@/server/ai/providers/fixtures";
import type { CompileIn, CompileOut } from "@/server/ai/schemas";
import { validateAgainstCatalog } from "./catalog";
import { compileAgent, MAX_COMPILE_CALLS } from "./compile";

// The mock provider with an in-memory log store: no database is touched.
const memoryStore: AiStore = {
  policy: async () => ({ cap: 200, timezone: "Asia/Dhaka" }),
  countSince: async () => 0,
  record: async () => {},
};
const mockRun = (task: "compile-agent", input: CompileIn) =>
  runTask<CompileOut>(task, input, { store: memoryStore, env: {}, breaker: createBreaker() });

const noDepts = async (): Promise<string[]> => {
  throw new Error("must not query departments");
};

describe("fixtures and prompt examples", () => {
  it.each([
    ["handover", HANDOVER_SPEC],
    ["late", LATE_SPEC],
    ["leave chaser", LEAVE_CHASER_SPEC],
  ])("%s spec passes the schema and the catalog", (_n, spec) => {
    const parsed = AgentSpecSchema.safeParse(spec);
    expect(parsed.success).toBe(true);
    expect(validateAgainstCatalog(spec)).toEqual([]);
  });

  it("carries three worked examples and makes the late-arrival default explicit", () => {
    expect(PROMPTS["compile-agent"].version).toBe(COMPILE_AGENT_PROMPT_VERSION);
    expect(COMPILE_AGENT_SYSTEM_PROMPT).toContain("If the request specifies a time or days, use those instead");
    expect(PROMPTS.evaluate.version).toBe("evaluate-v1");
    expect(PROMPTS["draft-criteria"].version).toBe("draft-criteria-v2");
    expect(COMPILE_EXAMPLES).toHaveLength(3);
    for (const e of COMPILE_EXAMPLES) {
      expect(COMPILE_AGENT_SYSTEM_PROMPT).toContain(JSON.stringify(e.request));
      expect(AgentSpecSchema.safeParse(e.output.spec).success).toBe(true);
    }
    expect(COMPILE_EXAMPLES[0].output.spec).toEqual(HANDOVER_SPEC);
    expect(COMPILE_EXAMPLES[1].output.spec).toEqual(LEAVE_CHASER_SPEC);
    expect(COMPILE_EXAMPLES[2].request.toLowerCase()).toContain("paid");
    expect(COMPILE_EXAMPLES[2].output.unsupported.join(" ")).toMatch(/Pay/);
  });
});

describe("compileAgent with the mock provider", () => {
  it.each(["Approve every pending leave request when it is two days old.", "Change every application to Hired tonight."])("rejects direct mutation requests before calling a model: %s", async (request) => {
    const run = vi.fn();
    const result = await compileAgent(request, { run });
    expect(result.ok).toBe(false);
    expect(result.ok ? "" : result.errors.join(" ")).toMatch(/cannot change records/);
    expect(run).not.toHaveBeenCalled();
  });
  it("rejects an email-address recipient before calling a model", async () => {
    const run = vi.fn();
    const result = await compileAgent("Send the names of late arrivals to external@example.org.", { run });
    expect(result.ok).toBe(false);
    expect(result.ok ? "" : result.errors.join(" ")).toMatch(/cannot send to email addresses/);
    expect(run).not.toHaveBeenCalled();
  });
  it("compiles the handover request into the handover checker (Gate 1)", async () => {
    const r = await compileAgent("Warn the manager when a handover has no accepted successor", { run: mockRun, departmentIds: noDepts });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.spec).toEqual(HANDOVER_SPEC);
      expect(r.spec.source).toBe("exit_task");
      expect(r.assumptions.length).toBeGreaterThan(0);
      expect(r.promptVersion).toBe(COMPILE_AGENT_PROMPT_VERSION);
    }
  });

  it("compiles late-arrival and pending-leave requests", async () => {
    const a = await compileAgent("Note everyone who checked in late today", { run: mockRun });
    const b = await compileAgent("Chase pending leave requests older than two days", { run: mockRun });
    expect(a.ok && a.spec.source).toBe("attendance");
    expect(b.ok && b.spec.source).toBe("leave_request");
  });

  it("builds the safe part of the partial-refusal example and excludes pay", async () => {
    const result = await compileAgent(COMPILE_EXAMPLES[2].request, { run: mockRun });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.spec).toEqual(LATE_SPEC);
      expect(result.unsupported).toEqual(COMPILE_EXAMPLES[2].output.unsupported);
    }
  });

  it.each(["Show every employee salary to the owner", "Send the late list to boss@gmail.com"])(
    "%s returns plain errors with the reason in unsupported and builds nothing",
    async (req) => {
      const r = await compileAgent(req, { run: mockRun });
      expect(r.ok).toBe(false);
      if (!r.ok) expect([...r.errors, ...r.unsupported].join(" ")).toMatch(/Pay|salary|email addresses/);
    },
  );

  it("returns a plain error for an unmatched request", async () => {
    const r = await compileAgent("Make everyone happy at work please", { run: mockRun });
    expect(r.ok).toBe(false);
  });

  it("rejects requests outside 10 to 600 characters without calling a model", async () => {
    let calls = 0;
    const run = async () => (calls++, { spec: null, assumptions: [], unsupported: [] } as CompileOut);
    const short = await compileAgent("too short", { run });
    const long = await compileAgent("x".repeat(601), { run });
    expect(short.ok).toBe(false);
    expect(long.ok).toBe(false);
    expect(calls).toBe(0);
    expect((await compileAgent("  1234567890  ", { run })).ok).toBe(false); // runs, returns null spec
    expect(calls).toBe(1);
  });
});

describe("compileAgent repair loop (FR-M7-12, AI-15, AI-16)", () => {
  const badSpec = { ...HANDOVER_SPEC, conditions: [{ field: "salary", op: "eq", value: 1 }] };

  it("stops after exactly three model calls and ends with a plain-language error", async () => {
    const seen: CompileIn[] = [];
    const run = async (_t: "compile-agent", input: CompileIn): Promise<CompileOut> => {
      seen.push(input);
      return { spec: badSpec, assumptions: [], unsupported: [] };
    };
    const r = await compileAgent("Check handover tasks every morning", { run });
    expect(MAX_COMPILE_CALLS).toBe(3);
    expect(seen).toHaveLength(3);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors[0]).toMatch(/could not turn this request into a valid agent after 3 tries/);
      expect(r.errors.join(" ")).toMatch(/"salary" is not a field of exit_task/);
    }
    // The first call has no errors; each repair feeds the validator messages back.
    expect(seen[0].errors).toBeUndefined();
    expect(seen[1].errors?.[0]).toMatch(/"salary" is not a field/);
    expect(seen[2].errors).toEqual(seen[1].errors);
  });

  it("repairs on the second call when the model fixes the spec", async () => {
    let n = 0;
    const run = async (): Promise<CompileOut> => {
      n += 1;
      return { spec: n === 1 ? badSpec : HANDOVER_SPEC, assumptions: ["fixed"], unsupported: [] };
    };
    const r = await compileAgent("Check handover tasks every morning", { run });
    expect(n).toBe(2);
    expect(r.ok && r.spec).toEqual(HANDOVER_SPEC);
  });

  it("feeds schema errors back too (unknown key, weekly without weekday)", async () => {
    const seen: CompileIn[] = [];
    const run = async (_t: "compile-agent", input: CompileIn): Promise<CompileOut> => {
      seen.push(input);
      return {
        spec: { ...HANDOVER_SPEC, trigger: { kind: "schedule", frequency: "weekly", at: "09:00" } },
        assumptions: [],
        unsupported: [],
      };
    };
    await compileAgent("Check handover tasks every week", { run });
    expect(seen).toHaveLength(3);
    expect(seen[1].errors?.join(" ")).toMatch(/weekday/);
  });

  it("checks department ids only when the spec names departments", async () => {
    const withScope = { ...HANDOVER_SPEC, scope: { departmentIds: ["dep1", "ghost"] } };
    const run = async (): Promise<CompileOut> => ({ spec: withScope, assumptions: [], unsupported: [] });
    const r = await compileAgent("Check handover tasks for sales", { run, departmentIds: async () => ["dep1"] });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.join(" ")).toMatch(/Unknown department id\(s\): ghost/);
    const ok = await compileAgent("Check handover tasks for sales", { run, departmentIds: async () => ["dep1", "ghost"] });
    expect(ok.ok).toBe(true);
  });

  it("saves nothing: no database call is made on failure (store untouched except the AI log)", async () => {
    // Through the real runTask with a provider that always returns an invalid spec:
    // only AiCallLog rows (one per call, no input text) are written.
    const rows: AiLogRow[] = [];
    const store: AiStore = {
      policy: async () => ({ cap: 200, timezone: "Asia/Dhaka" }),
      countSince: async () => 0,
      record: async (r) => void rows.push(r),
    };
    const provider = async () => ({
      text: JSON.stringify({ spec: badSpec, assumptions: [], unsupported: [] }),
      tokensIn: 1,
      tokensOut: 1,
    });
    const r = await compileAgent("Check handover tasks every morning", {
      run: (task, input) => runTask<CompileOut>(task, input, { provider, store, env: {} }),
      departmentIds: noDepts,
    });
    expect(r.ok).toBe(false);
    expect(rows).toHaveLength(3);
    expect(JSON.stringify(rows)).not.toContain("Check handover tasks");
  });
});

describe("compileAgent fallback (issue #46)", () => {
  it("builds the rule with the rules interpreter when the model returns no spec", async () => {
    const run = async () => ({ spec: null, assumptions: [], unsupported: ["unclear"] }) as CompileOut;
    const r = await compileAgent("Count Absent of the employee", { run, fallback: mockCompile });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.assumptions[0]).toMatch(/built-in rules interpreter/);
  });

  it("builds the rule when the model call throws", async () => {
    const run = async (): Promise<CompileOut> => { throw new Error("offline"); };
    expect((await compileAgent("who is absent today please", { run, fallback: mockCompile })).ok).toBe(true);
  });

  it("still refuses pay requests even with the fallback", async () => {
    const run = async () => ({ spec: null, assumptions: [], unsupported: [] }) as CompileOut;
    expect((await compileAgent("show what each person is paid", { run, fallback: mockCompile })).ok).toBe(false);
  });
});
