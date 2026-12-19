import { describe, expect, it } from "vitest";
import { findProtectedTerms, protectedWarning, validateCriteria } from "./criteria";

const ok = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `x${i}`, label: `Skill number ${i} for the job`, must: i === 0 }));

describe("protected-term guard", () => {
  it.each([
    ["Must be under 30 years old", "years old"],
    ["Age between 25 and 35", "age"],
    ["Preferred gender: female", "gender"],
    ["Same religion as the team", "religion"],
    ["Marital status: single or married", "marital"],
    ["Bangladeshi nationality", "nationality"],
    ["Attach a recent photo", "photo"],
    ["বয়স ৩০ এর নিচে", "বয়স"],
  ])("refuses %s", (label, term) => {
    expect(findProtectedTerms(label)).toContain(term);
    expect(protectedWarning(label)).not.toBeNull();
    const res = validateCriteria([...ok(3), { label, must: true }]);
    expect(res.ok).toBe(false);
  });

  it.each([
    "Leads a support team of 5 or more people",
    "Manages stakeholder messages and average response time",
    "Writes clear help-centre articles",
    "Uses Zendesk or Freshdesk",
    "Experience with message queues and data storage",
    "Communicates in English and Bangla",
  ])("accepts %s", (label) => {
    expect(findProtectedTerms(label)).toEqual([]);
    expect(protectedWarning(label)).toBeNull();
  });
});

describe("validateCriteria", () => {
  it("accepts 1 to 20 items and assigns ids (issue #38: no forced four)", () => {
    for (const n of [1, 2, 4, 8, 20]) {
      const r = validateCriteria(ok(n).map(({ label, must }) => ({ label, must })));
      expect(r.ok).toBe(true);
      if (r.ok) expect(r.criteria.map((c) => c.id)).toEqual(Array.from({ length: n }, (_, i) => `c${i + 1}`));
    }
  });

  it("refuses none and more than 20", () => {
    expect(validateCriteria(ok(0))).toEqual({ ok: false, error: "Add at least one criterion." });
    expect(validateCriteria(ok(21)).ok).toBe(false);
  });

  it("keeps the technical/other kind and defaults old criteria to other", () => {
    const r = validateCriteria([{ label: "Writes SQL", must: true, kind: "technical" }, { label: "Works with clients", must: false }]);
    expect(r.ok && r.criteria.map((c) => c.kind)).toEqual(["technical", "other"]);
  });

  it("refuses blank labels, repeats and non-lists", () => {
    expect(validateCriteria([...ok(3), { label: "  ", must: false }]).ok).toBe(false);
    expect(validateCriteria([...ok(3), { label: "SKILL NUMBER 0 FOR THE JOB", must: false }]).ok).toBe(false);
    expect(validateCriteria("nope").ok).toBe(false);
  });

  it("makes duplicate ids unique", () => {
    const r = validateCriteria(ok(4).map((c) => ({ ...c, id: "same" })));
    expect(r.ok).toBe(true);
    if (r.ok) expect(new Set(r.criteria.map((c) => c.id)).size).toBe(4);
  });
});
