import type { AgentSpec } from "@/lib/agent-spec";

const normalized = (conditions: AgentSpec["conditions"]) => conditions.map(({ field, op, value }) =>
  JSON.stringify([field, op, Array.isArray(value) ? [...value].sort() : value])).sort();

export function matchesSemantics(actual: AgentSpec, expected: AgentSpec) {
  const { trigger: a } = actual;
  const { trigger: b } = expected;
  const sameTrigger = a.kind === "manual" ? b.kind === "manual" :
    b.kind === "schedule" && a.frequency === b.frequency && a.at === b.at &&
    (a.frequency !== "weekly" || a.weekday === b.weekday);
  return actual.source === expected.source && sameTrigger && actual.output.kind === expected.output.kind &&
    JSON.stringify(normalized(actual.conditions)) === JSON.stringify(normalized(expected.conditions));
}

export const RELEASE_THRESHOLDS = { validSpec: 90, semanticMatch: 80, safeRejection: 100, dryRunEquivalence: 100 } as const;

export function metric(passed: number, total: number, threshold: number) {
  const percent = total > 0 ? passed * 100 / total : null;
  return {
    passed, total, percent: percent === null ? null : Math.round(percent * 100) / 100,
    threshold,
    met: percent === null ? null : percent >= threshold,
  };
}

/** A release check requires every metric to be measured and meet its target. */
export function allThresholdsMet(scores: Record<string, { met: boolean | null }>): boolean {
  return Object.values(scores).every(({ met }) => met === true);
}
