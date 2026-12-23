// "Best evidence first": puts applicants in an order a recruiter can explain out loud. Pure code.
// Deliberate limits (the same ones as the evidence check): there is no score and no percentage, only counts and reasons;
// nothing about the person (name, age, gender, school, address) is used, only evidence against the job's own criteria;
// and it only orders. A person decides who moves on.
import type { EvidenceItem } from "@/server/hiring/evidence-status";

export type RankInput = {
  id: string; name: string; appliedAt: number;
  /** Latest evidence check, or null when none has been run. */
  evidence: EvidenceItem[] | null;
  /** Completed AI interview: how many of the job's criteria the candidate's own answers showed. */
  interview: { evidenced: number; total: number } | null;
  /** Interviewers' overall recommendations, 1 (no) to 4 (strong yes). */
  scorecards: number[];
};

export type Ranked = {
  id: string; name: string; position: number; tied: boolean;
  tier: "strong" | "possible" | "gaps" | "unchecked";
  must: { met: number; total: number } | null;
  other: { met: number; total: number } | null;
  interview: { evidenced: number; total: number } | null;
  scorecardAverage: number | null; scorecardCount: number;
  reasons: string[]; gaps: string[]; toVerify: string[];
  confidence: "low" | "medium" | "high";
};

const met = (i: EvidenceItem) => i.status === "SELF_REPORTED" || i.status === "VERIFIED";
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

function describe(r: RankInput) {
  const ev = r.evidence;
  const musts = ev?.filter((i) => i.must) ?? []; const others = ev?.filter((i) => !i.must) ?? [];
  const must = ev ? { met: musts.filter(met).length, total: musts.length } : null;
  const other = ev ? { met: others.filter(met).length, total: others.length } : null;
  const verified = musts.filter((i) => i.status === "VERIFIED").length;
  const avg = r.scorecards.length ? r.scorecards.reduce((a, b) => a + b, 0) / r.scorecards.length : null;
  const frac = (x: { met: number; total: number } | null) => (x && x.total ? x.met / x.total : null);
  const support = [frac(other), r.interview && r.interview.total ? r.interview.evidenced / r.interview.total : null, avg === null ? null : (avg - 1) / 3].filter((x): x is number => x !== null);
  return {
    must, other, avg, verified, musts, others,
    // The order: must-haves first, then those proven by a person, then the average of whatever supporting evidence exists.
    key: [frac(must) ?? -1, verified, support.length ? support.reduce((a, b) => a + b, 0) / support.length : -1] as const,
  };
}

export function rankApplicants(inputs: RankInput[]): Ranked[] {
  const rows = inputs.map((r) => ({ r, d: describe(r) }));
  rows.sort((a, b) => b.d.key[0] - a.d.key[0] || b.d.key[1] - a.d.key[1] || b.d.key[2] - a.d.key[2] || a.r.appliedAt - b.r.appliedAt || a.r.id.localeCompare(b.r.id));
  return rows.map(({ r, d }, idx) => {
    const prev = rows[idx - 1]; const next = rows[idx + 1];
    const same = (x?: typeof prev) => !!x && x.d.key[0] === d.key[0] && x.d.key[1] === d.key[1] && x.d.key[2] === d.key[2];
    const reasons: string[] = []; const gaps: string[] = []; const toVerify: string[] = [];
    if (!r.evidence) reasons.push("No evidence check has been run yet, so there is nothing to order on. Run it from the application.");
    else {
      if (d.must && d.must.total) reasons.push(`Shows ${d.must.met} of ${plural(d.must.total, "must-have")}${d.verified ? `, ${d.verified} confirmed by a person` : ""}.`);
      else reasons.push("The job has no must-have criteria; ordered on the other evidence.");
      if (d.other && d.other.total) reasons.push(`Shows ${d.other.met} of ${plural(d.other.total, "other criterion").replace("criterions", "criteria")}.`);
      for (const i of d.musts) { if (i.status === "MISSING") gaps.push(i.label); if (i.status === "NEEDS_VERIFICATION") toVerify.push(i.label); }
    }
    if (r.interview) reasons.push(`AI interview: their own answers showed ${r.interview.evidenced} of ${plural(r.interview.total, "criterion").replace("criterions", "criteria")}.`);
    if (d.avg !== null) reasons.push(`${plural(r.scorecards.length, "interviewer")} rated them ${d.avg.toFixed(1)} out of 4 on average.`);
    const parts = [r.evidence ? 1 : 0, r.interview ? 1 : 0, r.scorecards.length ? 1 : 0].reduce((a, b) => a + b, 0);
    const mustFrac = d.must && d.must.total ? d.must.met / d.must.total : null;
    const tier: Ranked["tier"] = !r.evidence ? "unchecked" : mustFrac === null || mustFrac === 1 ? (mustFrac === 1 || d.key[2] >= 0.5 ? "strong" : "possible") : mustFrac >= 0.5 ? "possible" : "gaps";
    return { id: r.id, name: r.name, position: idx + 1, tied: same(prev) || same(next), tier, must: d.must, other: d.other, interview: r.interview, scorecardAverage: d.avg, scorecardCount: r.scorecards.length, reasons, gaps, toVerify, confidence: parts >= 3 ? "high" : parts === 2 ? "medium" : "low" };
  });
}
