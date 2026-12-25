import { describe, expect, it } from "vitest";
import { dustColor, dustRadius, dustTarget, speechEnvelope } from "./dust";

const angles = Array.from({ length: 72 }, (_, i) => (i / 72) * Math.PI * 2);
const spread = (amp: number) => {
  const r = angles.map((a) => dustRadius(a, 1.3, amp, 0, 0, 0));
  return Math.max(...r) - Math.min(...r);
};

describe("dust ring", () => {
  it("sits exactly on the ring when nothing moves it", () => {
    for (const a of angles) expect(dustRadius(a, 4.2, 0, 1.7, 1, 0.05)).toBeCloseTo(1.05, 10);
  });

  it("deforms more the louder it is, and never runs away", () => {
    expect(spread(0.2)).toBeGreaterThan(spread(0.05) * 3);
    for (const a of angles) {
      const r = dustRadius(a, 9, 0.23, 2, 1, 0.25);
      expect(r).toBeGreaterThan(0.5);
      expect(r).toBeLessThan(2);
    }
  });

  it("moves loose grains further out than fixed ones", () => {
    expect(dustRadius(1, 2, 0.2, 0, 1, 0)).toBeGreaterThan(dustRadius(1, 2, 0.2, 0, 0, 0));
  });

  it("is loudest while speaking or listening and calm when idle", () => {
    expect(dustTarget("speaking", 1, 0).amp).toBeGreaterThan(dustTarget("idle", 0, 0).amp * 8);
    expect(dustTarget("listening", 0.9, 0).amp).toBeGreaterThan(dustTarget("listening", 0.1, 0).amp);
    expect(dustTarget("thinking", null, 0).spin).toBeGreaterThan(dustTarget("idle", null, 0).spin * 8);
  });

  it("uses a measured level when it has one, and a stand-in voice when it does not", () => {
    expect(dustTarget("speaking", 0, 3).amp).toBeCloseTo(0.03, 10);
    const moves = Array.from({ length: 200 }, (_, i) => dustTarget("speaking", null, i * 0.07).amp);
    expect(Math.max(...moves) - Math.min(...moves)).toBeGreaterThan(0.08);
  });

  it("keeps the stand-in loudness between 0 and 1", () => {
    for (let t = 0; t < 120; t += 0.05) {
      const e = speechEnvelope(t);
      expect(e).toBeGreaterThanOrEqual(0);
      expect(e).toBeLessThanOrEqual(1);
    }
  });

  it("wraps colours around the ring and stays a valid colour", () => {
    expect(dustColor(0)).toEqual(dustColor(1));
    expect(dustColor(-0.25)).toEqual(dustColor(0.75));
    for (let i = 0; i < 50; i++) for (const c of dustColor(i / 50)) { expect(c).toBeGreaterThanOrEqual(0); expect(c).toBeLessThanOrEqual(255); }
  });

  it("ignores a broken level rather than producing NaN", () => {
    expect(Number.isFinite(dustTarget("listening", Number.NaN, 1).amp)).toBe(true);
    expect(dustTarget("speaking", 7, 1).amp).toBeCloseTo(0.23, 10);
  });
});
