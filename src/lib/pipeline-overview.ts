// Issues #39 and #48: the hiring pipeline at a glance. Pure code: rows in, numbers out.
// Never ranks or scores people; "needs attention" is only how long someone has waited in a stage.
export type PipelineApp = { id: string; name: string; jobId: string; jobTitle: string; stage: "APPLIED" | "SCREEN" | "INTERVIEW" | "OFFER" | "HIRED" | "REJECTED"; stageChangedAt: string; createdAt: string };
export type PipelineInterview = { id: string; applicationId: string; name: string; jobTitle: string; scheduledAt: string; mode: string };
export type PipelineOffer = { applicationId: string; state: "DRAFT" | "PENDING_APPROVAL" | "APPROVED" | "SENT" | "ACCEPTED" | "DECLINED" };

export const STUCK_AFTER_DAYS: Record<PipelineApp["stage"], number> = { APPLIED: 7, SCREEN: 7, INTERVIEW: 14, OFFER: 7, HIRED: Infinity, REJECTED: Infinity };
const DAY = 86_400_000;

export type PipelineOverview = {
  counts: Record<PipelineApp["stage"], number>;
  kpis: { active: number; hiredThisMonth: number; hiredTotal: number; rejected: number; avgDaysToHire: number | null; offersOut: number; offerAcceptance: number | null; interviewsNext14: number };
  attention: { id: string; name: string; jobTitle: string; stage: PipelineApp["stage"]; days: number }[];
  upcoming: PipelineInterview[];
};

export function summarisePipeline(apps: PipelineApp[], interviews: PipelineInterview[], offers: PipelineOffer[], now: Date): PipelineOverview {
  const counts = { APPLIED: 0, SCREEN: 0, INTERVIEW: 0, OFFER: 0, HIRED: 0, REJECTED: 0 } as PipelineOverview["counts"];
  for (const a of apps) counts[a.stage] += 1;
  const month = now.toISOString().slice(0, 7);
  const hired = apps.filter((a) => a.stage === "HIRED");
  const toHire = hired.map((a) => (Date.parse(a.stageChangedAt) - Date.parse(a.createdAt)) / DAY).filter((d) => d >= 0);
  const decided = offers.filter((o) => o.state === "ACCEPTED" || o.state === "DECLINED");
  const upcoming = interviews.filter((i) => { const t = Date.parse(i.scheduledAt); return t >= now.getTime() && t <= now.getTime() + 14 * DAY; })
    .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
  const attention = apps.map((a) => ({ id: a.id, name: a.name, jobTitle: a.jobTitle, stage: a.stage, days: Math.max(0, Math.floor((now.getTime() - Date.parse(a.stageChangedAt)) / DAY)) }))
    .filter((a) => a.days >= STUCK_AFTER_DAYS[a.stage]).sort((x, y) => y.days - x.days || x.name.localeCompare(y.name));
  return {
    counts,
    kpis: {
      active: counts.APPLIED + counts.SCREEN + counts.INTERVIEW + counts.OFFER,
      hiredThisMonth: hired.filter((a) => a.stageChangedAt.startsWith(month)).length,
      hiredTotal: counts.HIRED, rejected: counts.REJECTED,
      avgDaysToHire: toHire.length ? Math.round(toHire.reduce((s, d) => s + d, 0) / toHire.length) : null,
      offersOut: offers.filter((o) => o.state === "PENDING_APPROVAL" || o.state === "APPROVED" || o.state === "SENT").length,
      offerAcceptance: decided.length ? Math.round((decided.filter((o) => o.state === "ACCEPTED").length / decided.length) * 100) : null,
      interviewsNext14: upcoming.length,
    },
    attention, upcoming,
  };
}
