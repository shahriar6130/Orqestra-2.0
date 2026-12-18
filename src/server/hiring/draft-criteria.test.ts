import { describe, expect, it, vi } from "vitest";
import { AiUnavailable } from "../ai/client";
import { mockDraftCriteria } from "../ai/providers/mock";
import { DRAFT_MSG, draftCriteriaWith } from "./draft-criteria";

const title = "Customer Support Team Lead";
const desc = "Lead a small support team and handle escalated customer issues.";

describe("draftCriteriaWith (FR-M9-02)", () => {
  it("returns a draft from the mock with the prompt version", async () => {
    const r = await draftCriteriaWith(async (i) => mockDraftCriteria(i.jobTitle, i.description, i.existing), title, desc);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.promptVersion).toBe("draft-criteria-v2");
    expect(r.criteria.length).toBeGreaterThanOrEqual(1);
    expect(r.criteria.every((c) => c.label.length > 0)).toBe(true);
  });

  it("never touches the database: the only dependency is the model call", async () => {
    // draftCriteriaWith takes no store; a draft is saved only through the job editor's Save (updateJob).
    const run = vi.fn(async () => ({ criteria: [1, 2, 3, 4].map((n) => ({ label: `Task ${n} done well`, must: false, kind: "other" as const })) }));
    await draftCriteriaWith(run, title, desc);
    expect(run).toHaveBeenCalledOnce();
    expect(run).toHaveBeenCalledWith({ jobTitle: title, description: desc });
  });

  it("flags drafted labels that describe a person, not the work", async () => {
    const r = await draftCriteriaWith(
      async () => ({ criteria: [{ label: "Young and energetic", must: true, kind: "other" as const }, { label: "Uses Zendesk", must: false, kind: "technical" as const }, { label: "Writes help articles", must: false, kind: "other" as const }, { label: "Leads a team", must: true, kind: "other" as const }] }),
      title,
      desc,
    );
    if (!r.ok) throw new Error("expected ok");
    expect(r.criteria[0].warning).toMatch(/describes a person/);
    expect(r.criteria[1].warning).toBeNull();
  });

  it("offers the manual path when AI is unavailable (AI-21)", async () => {
    const r = await draftCriteriaWith(async () => { throw new AiUnavailable(); }, title, desc);
    expect(r).toEqual({ ok: false, error: DRAFT_MSG.aiDown, aiUnavailable: true });
  });

  it("asks for a title and description before calling the model", async () => {
    const run = vi.fn();
    expect(await draftCriteriaWith(run, "", "short")).toEqual({ ok: false, error: DRAFT_MSG.needText });
    expect(run).not.toHaveBeenCalled();
  });
});

describe("existing criteria are kept (issue #38)", () => {
  it("sends what the person wrote to the model and drops any repeat in the answer", async () => {
    const run = vi.fn(async () => ({ criteria: [{ label: "Leads a team", must: true, kind: "other" as const }, { label: "Uses Zendesk", must: false, kind: "technical" as const }] }));
    const r = await draftCriteriaWith(run, title, desc, ["  leads a team ", ""]);
    expect(run).toHaveBeenCalledWith({ jobTitle: title, description: desc, existing: ["leads a team"] });
    expect(r.ok && r.criteria.map((c) => c.label)).toEqual(["Uses Zendesk"]);
    expect(r.ok && r.criteria[0].kind).toBe("technical");
  });
});
