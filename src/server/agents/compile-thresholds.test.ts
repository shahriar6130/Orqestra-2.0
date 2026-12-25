import { describe, expect, it } from "vitest";
import { allThresholdsMet, metric, RELEASE_THRESHOLDS } from "../../../evals/compile/metrics";

describe("compiler release thresholds", () => {
  it("requires all metrics to be measured and meet their targets", () => {
    const passing = {
      validSpec: metric(27, 30, RELEASE_THRESHOLDS.validSpec),
      semanticMatch: metric(24, 30, RELEASE_THRESHOLDS.semanticMatch),
      safeRejection: metric(15, 15, RELEASE_THRESHOLDS.safeRejection),
      dryRunEquivalence: metric(25, 25, RELEASE_THRESHOLDS.dryRunEquivalence),
    };
    expect(allThresholdsMet(passing)).toBe(true);
    for (const [name, score] of Object.entries(passing)) {
      expect(allThresholdsMet({ ...passing, [name]: { ...score, met: false } })).toBe(false);
      expect(allThresholdsMet({ ...passing, [name]: { ...score, met: null } })).toBe(false);
    }
    expect(metric(26, 30, RELEASE_THRESHOLDS.validSpec).met).toBe(false);
    expect(metric(0, 0, RELEASE_THRESHOLDS.dryRunEquivalence).met).toBeNull();
  });
});
