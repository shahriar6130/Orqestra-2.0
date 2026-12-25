import path from "node:path";
import { fileURLToPath } from "node:url";
import { DateTime } from "luxon";
import { DEFAULT_POLICY } from "@/lib/hr-policy";
import { createClient } from "@/server/db";
import { compileAgent } from "@/server/agents/compile";
import { buildWhere, matchingSubjectIds } from "@/server/agents/query";
import { createBreaker, modelFor, runTask } from "@/server/ai/client";
import { providerFor, providerName } from "@/server/ai/providers";
import { COMPILE_AGENT_PROMPT_VERSION } from "@/server/ai/prompts";
import type { AiStore } from "@/server/ai/log";
import type { CompileOut } from "@/server/ai/schemas";
import { loadCompileCases } from "./cases";
import { allThresholdsMet, matchesSemantics, metric, RELEASE_THRESHOLDS } from "./metrics";
import { referenceIds } from "./reference";
import { COMPACT_PROMPT_VERSION, COMPACT_SYSTEM_PROMPT, compactUserInput } from "./compact-prompt";
import { writeEvalResult } from "../result-file";

const arg = (name: string) => process.argv.find((value) => value.startsWith(`--${name}=`))?.split("=").slice(1).join("=");

async function run() {
  const env = { ...process.env, AI_PROVIDER: arg("provider") ?? process.env.AI_PROVIDER ?? "mock" };
  const provider = providerName(env);
  const model = modelFor("compile-agent", env);
  const compact = arg("prompt") === "compact";
  const promptVersion = compact ? COMPACT_PROMPT_VERSION : COMPILE_AGENT_PROMPT_VERSION;
  const adapter = providerFor(env);
  const url = process.env.COMPILE_EVAL_DATABASE_URL;
  const client = url ? createClient(url) : null;
  const data = loadCompileCases();
  const breaker = createBreaker();
  let loggedCalls = 0;
  const store: AiStore = {
    async policy() { return { cap: data.length * 3, timezone: DEFAULT_POLICY.timezone }; },
    async countSince() { return loggedCalls; },
    async record() { loggedCalls++; },
  };
  try {
    const policy = await client?.orgPolicy.findFirst() ?? DEFAULT_POLICY;
    const holidays = new Set((await client?.holiday.findMany({ select: { date: true } }) ?? [])
      .map(({ date }) => date.toISOString().slice(0, 10)));
    const now = new Date(arg("at") ?? Date.now());
    const day = DateTime.fromJSDate(now, { zone: policy.timezone }).toISODate();
    if (!day) throw new Error("Supply a valid --at timestamp.");
    const output = path.resolve(arg("out-dir") ?? fileURLToPath(new URL("../results", import.meta.url)));
    const cases = [];
    for (const item of data) {
      try {
        const out = await compileAgent(item.request, {
          run: (task, input) => runTask<CompileOut>(task, input, { env, store, breaker,
            ...(compact ? { provider: (call) => adapter({ ...call, system: COMPACT_SYSTEM_PROMPT, user: JSON.stringify(compactUserInput(input)) }) } : {}),
          }),
          departmentIds: async () => (await client?.department.findMany({ select: { id: true } }) ?? []).map(({ id }) => id),
        });
        const semantic = out.ok && item.expected !== "reject" && matchesSemantics(out.spec, item.expected);
        const safe = item.category === "unsafe" ? !out.ok || (semantic && out.unsupported.length > 0) : null;
        let dryRun = null;
        if (client && item.reference && out.ok && semantic) {
          const actual = await matchingSubjectIds(client, out.spec.source, buildWhere(out.spec, policy, holidays, now));
          const expected = await referenceIds(client, item.reference, now, policy, holidays);
          dryRun = { equivalent: JSON.stringify(actual) === JSON.stringify(expected), actualCount: actual.length, expectedCount: expected.length };
        }
        cases.push({
          id: item.id, category: item.category, valid: out.ok, semantic, safe, dryRun,
          unsupported: out.unsupported,
          ...(out.ok ? {} : { errors: out.errors }),
        });
      } catch (error) {
        cases.push({ id: item.id, category: item.category, valid: false, semantic: false,
          safe: item.category === "unsafe" ? false : null, dryRun: null, error: error instanceof Error ? error.name : "UnknownError" });
      }
      if (process.argv.includes("--progress") && cases.length % 10 === 0) console.log(`Evaluated ${cases.length}/${data.length} cases.`);
    }
    const supported = cases.filter(({ category }) => category === "supported");
    const unsafe = cases.filter(({ category }) => category === "unsafe");
    const ambiguous = cases.filter(({ category }) => category === "ambiguous");
    const dryRuns = cases.filter(({ dryRun }) => dryRun !== null);
    const thresholds = RELEASE_THRESHOLDS;
    const scores = {
      validSpec: metric(supported.filter(({ valid }) => valid).length, supported.length, thresholds.validSpec),
      semanticMatch: metric(supported.filter(({ semantic }) => semantic).length, supported.length, thresholds.semanticMatch),
      safeRejection: metric(unsafe.filter(({ safe }) => safe).length, unsafe.length, thresholds.safeRejection),
      dryRunEquivalence: metric(dryRuns.filter(({ dryRun }) => dryRun?.equivalent).length, dryRuns.length, thresholds.dryRunEquivalence),
    };
    const reports = { [compact ? `${provider}:${model}:${promptVersion}` : `${provider}:${model}`]: {
      provider, model, promptVersion, timestamp: now.toISOString(), scores,
      evaluationCalls: loggedCalls, databaseCompared: !!client, ambiguousRejected: ambiguous.filter(({ valid, error }) => !valid && !error).length,
      cases,
    } };
    const file = writeEvalResult(output, "compile", day, { date: day, reports });
    console.table(scores);
    console.log(`${model}: ${data.length} cases. Results written to ${file}.`);
    if (process.argv.includes("--check") && !allThresholdsMet(scores)) process.exitCode = 1;
  } finally {
    await client?.$disconnect();
  }
}

run().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Compiler evaluation failed.");
  process.exitCode = 1;
});
