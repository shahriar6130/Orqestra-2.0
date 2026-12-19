import { describe, expect, it } from "vitest";
import { buildAssessment, cleanAnswer, clampQuestions, fallbackQuestion, interviewCriteria, verifiedQuote } from "./ai-interview";

const criteria = [{ id: "c1", label: "Writes automated tests.", must: true }, { id: "c2", label: "Mentors juniors", must: false }];

describe("answers", () => {
  it("trims, strips control characters and enforces limits", () => {
    expect(cleanAnswer("  hello \u0000world ")).toEqual({ ok: true, text: "hello world" });
    expect(cleanAnswer(" ")).toMatchObject({ ok: false });
    expect(cleanAnswer(undefined)).toMatchObject({ ok: false });
    expect(cleanAnswer("x".repeat(4001))).toMatchObject({ ok: false });
  });
  it("keeps the question count between 3 and 10", () => {
    expect([clampQuestions(1), clampQuestions(5), clampQuestions(99), clampQuestions("x")]).toEqual([3, 5, 10, 5]);
  });
  it("reads job criteria defensively", () => {
    expect(interviewCriteria([{ id: "a", label: " X ", must: true }, { id: 1 }, null, { id: "b", label: "" }])).toEqual([{ id: "a", label: "X", must: true }]);
    expect(interviewCriteria("nope")).toEqual([]);
  });
});

describe("offline questions", () => {
  it("opens with background, then goes through must-have criteria first", () => {
    expect(fallbackQuestion("Engineer", criteria, 0)).toMatch(/background/);
    expect(fallbackQuestion("Engineer", criteria, 1)).toContain("Writes automated tests");
    expect(fallbackQuestion("Engineer", criteria, 2)).toContain("Mentors juniors");
    expect(fallbackQuestion("Engineer", [], 1)).toMatch(/proud/);
  });
});

describe("quotes must be real", () => {
  const answers = ["I wrote unit tests for the billing service.\nIt cut bugs a lot."];
  it("accepts a verbatim quote, ignoring case and spacing", () => {
    expect(verifiedQuote("wrote unit  tests for the billing service", answers)).not.toBeNull();
  });
  it("drops invented, empty or too-short quotes", () => {
    expect(verifiedQuote("I led a team of ten engineers", answers)).toBeNull();
    expect(verifiedQuote(null, answers)).toBeNull();
    expect(verifiedQuote("tests", answers)).toBeNull();
  });
  it("never marks a criterion evidenced on an unverifiable quote", () => {
    const a = buildAssessment({ summary: " ok ", criteria: [{ id: "c1", evidenced: true, quote: "made up sentence here" }, { id: "c2", evidenced: true, quote: "unit tests for the billing service" }], followUps: ["a", " "] }, criteria, answers, "v1");
    expect(a.criteria.map((c) => [c.id, c.evidenced])).toEqual([["c1", false], ["c2", true]]);
    expect(a.followUps).toEqual(["a"]);
    expect(a.summary).toBe("ok");
  });
});
