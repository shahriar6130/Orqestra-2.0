import { describe, expect, it } from "vitest";
import { blankPacket, mergePackets } from "../../../evals/evidence/marking";

describe("independent evidence marking", () => {
  it("omits designed answers and combines complete independent marks in dataset order", () => {
    const a = blankPacket(), b = blankPacket();
    expect(a.resumes).toHaveLength(30);
    expect(a.marks).toHaveLength(180);
    expect(JSON.stringify(a)).not.toContain("designed");
    expect(JSON.stringify(a)).not.toContain("markerA");
    for (const mark of a.marks) mark.supported = true;
    for (const mark of b.marks) mark.supported = false;
    b.marks.reverse();
    const merged = mergePackets(a, b);
    expect(merged).toHaveLength(180);
    expect(merged[0]).toEqual({ resume: "ev01", criterion: "c1", markerA: true, markerB: false });
  });

  it("rejects incomplete, duplicate, or changed dataset packets", () => {
    const complete = () => { const p = blankPacket(); for (const mark of p.marks) mark.supported = true; return p; };
    const a = complete(), incomplete = complete();
    incomplete.marks[0].supported = null;
    expect(() => mergePackets(a, incomplete)).toThrow();
    const duplicate = complete(); duplicate.marks[0] = duplicate.marks[1];
    expect(() => mergePackets(a, duplicate)).toThrow();
    const changed = complete(); changed.resumes[0].text += " changed";
    expect(() => mergePackets(a, changed)).toThrow();
  });
});
