import { describe, expect, it } from "vitest";
import type { EvidenceItem } from "@/server/hiring/evidence-status";
import { rankApplicants, type RankInput } from "./ranking";

const ev = (id: string, must: boolean, status: EvidenceItem["status"]): EvidenceItem => ({ id, label: `Skill ${id}`, must, status, quote: null, sourceType: null, sourceId: null, verifiedById: null, verifiedAt: null });
const app = (id: string, items: EvidenceItem[] | null, extra: Partial<RankInput> = {}): RankInput => ({ id, name: `P ${id}`, appliedAt: Number(id.charCodeAt(0)), evidence: items, interview: null, scorecards: [], ...extra });

describe("rankApplicants", () => {
  it("puts the person who meets more must-haves first, and the unchecked last", () => {
    const r = rankApplicants([
      app("a", null),
      app("b", [ev("1", true, "SELF_REPORTED"), ev("2", true, "MISSING")]),
      app("c", [ev("1", true, "SELF_REPORTED"), ev("2", true, "VERIFIED")]),
    ]);
    expect(r.map((x) => x.id)).toEqual(["c", "b", "a"]);
    expect(r[0]!.tier).toBe("strong"); expect(r[1]!.tier).toBe("possible"); expect(r[2]!.tier).toBe("unchecked");
  });
  it("breaks must-have ties on what a person confirmed, then on interview and interviewer evidence", () => {
    const same = [ev("1", true, "SELF_REPORTED"), ev("2", false, "MISSING")];
    const r = rankApplicants([
      app("a", same),
      app("b", [ev("1", true, "VERIFIED"), ev("2", false, "MISSING")]),
      app("c", same, { scorecards: [4, 4] }),
    ]);
    expect(r.map((x) => x.id)).toEqual(["b", "c", "a"]);
  });
  it("explains in words, names the gaps, and never uses the name or the date as more than the last tiebreak", () => {
    const [x] = rankApplicants([app("a", [ev("1", true, "MISSING"), ev("2", true, "NEEDS_VERIFICATION"), ev("3", true, "SELF_REPORTED")], { interview: { evidenced: 1, total: 3 }, scorecards: [2, 3] })]);
    expect(x!.reasons.join(" ")).toMatch(/1 of 3 must-haves/);
    expect(x!.gaps).toEqual(["Skill 1"]); expect(x!.toVerify).toEqual(["Skill 2"]);
    expect(x!.reasons.join(" ")).toMatch(/2 interviewers rated them 2\.5 out of 4/);
    expect(x!.confidence).toBe("high"); expect(x!.tier).toBe("gaps");
  });
  it("marks real ties, so nobody reads a tiny difference as a verdict", () => {
    const items = [ev("1", true, "SELF_REPORTED")];
    const r = rankApplicants([app("a", items), app("b", items)]);
    expect(r.every((x) => x.tied)).toBe(true);
  });
  it("does not change the order when only names change", () => {
    const items = [ev("1", true, "SELF_REPORTED"), ev("2", true, "MISSING")];
    const one = rankApplicants([app("a", items, { name: "Aaa" }), app("b", [ev("1", true, "SELF_REPORTED"), ev("2", true, "SELF_REPORTED")], { name: "Zzz" })]);
    const two = rankApplicants([app("a", items, { name: "Zzz" }), app("b", [ev("1", true, "SELF_REPORTED"), ev("2", true, "SELF_REPORTED")], { name: "Aaa" })]);
    expect(one.map((x) => x.id)).toEqual(two.map((x) => x.id));
  });
});
