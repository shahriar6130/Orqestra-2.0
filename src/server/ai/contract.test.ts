import { describe, expect, it } from "vitest";
import { catalogSummary } from "@/server/agents/catalog";
import { buildCall } from "./client";
import { buildEvaluateInput } from "./evaluate-input";
import {
  CompileIn,
  CompileOut,
  DraftCriteriaIn,
  DraftCriteriaOut,
  EvaluateIn,
  EvaluateOut,
} from "./schemas";

const criterion = { id: "c1", label: "Has managed a team", must: true };

describe("EvaluateIn / EvaluateOut", () => {
  const input = {
    jobTitle: "Engineer",
    criteria: [criterion],
    sources: [{ id: "d1", type: "resume" as const, text: "text" }],
  };
  it("accepts a valid input and rejects bad ones", () => {
    expect(EvaluateIn.safeParse(input).success).toBe(true);
    expect(EvaluateIn.safeParse({ ...input, criteria: [] }).success).toBe(false);
    expect(EvaluateIn.safeParse({ ...input, criteria: Array(21).fill(criterion) }).success).toBe(false);
    expect(EvaluateIn.safeParse({ ...input, sources: [] }).success).toBe(false);
    expect(
      EvaluateIn.safeParse({ ...input, sources: [{ id: "d", type: "other", text: "t" }] }).success,
    ).toBe(false);
    expect(
      EvaluateIn.safeParse({ ...input, sources: [{ id: "d", type: "resume", text: "x".repeat(24001) }] }).success,
    ).toBe(false);
  });
  it("validates the output shape and limits", () => {
    const out = {
      summary: "s",
      strengths: [],
      concerns: [],
      questions: [],
      criteria: [{ id: "c1", supported: true, quote: "q", sourceId: "d1" }],
    };
    expect(EvaluateOut.safeParse(out).success).toBe(true);
    expect(EvaluateOut.safeParse({ ...out, strengths: Array(6).fill("x") }).success).toBe(false);
    expect(EvaluateOut.safeParse({ ...out, questions: Array(7).fill("x") }).success).toBe(false);
    expect(
      EvaluateOut.safeParse({ ...out, criteria: [{ id: "c1", supported: true, quote: "q".repeat(401), sourceId: "d" }] })
        .success,
    ).toBe(false);
    expect(EvaluateOut.safeParse({ ...out, summary: undefined }).success).toBe(false);
  });
  it("has no score, rank or recommendation field", () => {
    expect(Object.keys(EvaluateOut.shape)).toEqual(["summary", "strengths", "concerns", "questions", "criteria"]);
  });
});

describe("DraftCriteria contracts", () => {
  it("accepts 1 to 12 criteria, with an optional kind (issue #38)", () => {
    const c = { label: "Does x", must: true };
    expect(DraftCriteriaOut.safeParse({ criteria: [] }).success).toBe(false);
    expect(DraftCriteriaOut.safeParse({ criteria: [c] }).success).toBe(true);
    expect(DraftCriteriaOut.safeParse({ criteria: Array(12).fill(c) }).success).toBe(true);
    expect(DraftCriteriaOut.safeParse({ criteria: Array(13).fill(c) }).success).toBe(false);
    expect(DraftCriteriaOut.parse({ criteria: [c] }).criteria[0].kind).toBe("other");
    expect(DraftCriteriaOut.safeParse({ criteria: [{ ...c, kind: "nonsense" }] }).success).toBe(false);
    expect(DraftCriteriaOut.safeParse({ criteria: [{ label: "x".repeat(121), must: true }] }).success).toBe(false);
  });
  it("input limits the description to 6000 characters", () => {
    expect(DraftCriteriaIn.safeParse({ jobTitle: "t", description: "x".repeat(6000) }).success).toBe(true);
    expect(DraftCriteriaIn.safeParse({ jobTitle: "t", description: "x".repeat(6001) }).success).toBe(false);
  });
});

describe("Compile contracts", () => {
  it("limits the request to 10..600 characters", () => {
    expect(CompileIn.safeParse({ request: "short", catalog: {} }).success).toBe(false);
    expect(CompileIn.safeParse({ request: "x".repeat(10), catalog: {} }).success).toBe(true);
    expect(CompileIn.safeParse({ request: "x".repeat(600), catalog: {} }).success).toBe(true);
    expect(CompileIn.safeParse({ request: "x".repeat(601), catalog: {} }).success).toBe(false);
  });
  it("output allows a null spec, up to 6 assumptions and 6 unsupported parts", () => {
    expect(CompileOut.safeParse({ spec: null, assumptions: [], unsupported: ["x"] }).success).toBe(true);
    expect(CompileOut.safeParse({ spec: {}, assumptions: Array(7).fill("a"), unsupported: [] }).success).toBe(false);
    expect(CompileOut.safeParse({ spec: {}, assumptions: [], unsupported: Array(7).fill("a") }).success).toBe(false);
    expect(CompileOut.safeParse({ assumptions: [], unsupported: [] }).success).toBe(false); // spec must be present, even if null
  });
});

describe("evaluate request carries no candidate identity (AI-11)", () => {
  const candidate = {
    name: "Nusrat Jahan Lipi",
    email: "nusrat.lipi@example.com",
    phone: "+880 1711-223344",
    address: "House 12, Road 5, Dhanmondi",
    dob: "12 March 1994",
    linkedin: "linkedin.com/in/nusrat-lipi",
  };
  const resume = [
    `${candidate.name}`,
    `Email: ${candidate.email}  Phone: ${candidate.phone}`,
    `Profile: https://${candidate.linkedin}`,
    `Date of birth: ${candidate.dob}`,
    "Photo: passport size attached",
    "Led a team of five engineers at Acme, 2019 - 2022.",
    "Nusrat built the billing service.",
  ].join("\n");

  it("serialised payload contains none of the fixture candidate's identifiers", () => {
    const input = buildEvaluateInput({
      jobTitle: "Backend Engineer",
      criteria: [criterion],
      candidateName: candidate.name,
      documents: [{ id: "doc1", type: "resume", text: resume }],
    });
    const call = buildCall("evaluate", EvaluateIn.parse(input));
    const payload = call.system + call.user;
    for (const secret of [
      "Nusrat",
      "Jahan",
      "Lipi",
      candidate.email,
      "nusrat.lipi",
      candidate.phone,
      "1711",
      "223344",
      candidate.linkedin,
      "linkedin",
      candidate.dob,
      "1994",
      "passport",
      "Date of birth",
      "Photo",
    ]) {
      expect(payload.toLowerCase(), secret).not.toContain(secret.toLowerCase());
    }
    // The work content survives.
    expect(call.user).toContain("Led a team of five engineers");
    expect(Object.keys(JSON.parse(call.user)).sort()).toEqual(["criteria", "jobTitle", "sources"]);
  });
});

describe("compile-agent payload (AI-12)", () => {
  it("is only the sentence, the catalog summary and optional errors", () => {
    const catalog = catalogSummary();
    const call = buildCall("compile-agent", CompileIn.parse({ request: "Check handover tasks daily", catalog }));
    const body = JSON.parse(call.user);
    expect(Object.keys(body)).toEqual(["request", "catalog"]);
    expect(body.request).toBe("Check handover tasks daily");
    expect(body.catalog).toEqual(JSON.parse(JSON.stringify(catalog)));
    expect(call.temperature).toBe(0);
  });

  it("catalog summary snapshot lists structure and no database column paths", () => {
    const s = catalogSummary();
    expect(Object.keys(s.sources)).toEqual(["attendance", "leave_request", "exit_task", "application"]);
    expect(Object.keys(s)).toEqual([
      "sources",
      "operators",
      "outputKinds",
      "severities",
      "roleRecipients",
      "triggers",
      "limits",
    ]);
    const text = JSON.stringify(s);
    for (const column of ["employee.user.name", "case.employee.user.name", "case.lastWorkingDay"]) {
      expect(text).not.toContain(column);
    }
  });
});
