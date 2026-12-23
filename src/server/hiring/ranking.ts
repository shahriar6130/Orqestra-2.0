// Loads a job's open applicants and orders them with the pure ranking rules (src/lib/ranking.ts).
import { rankApplicants, type Ranked } from "@/lib/ranking";
import { db } from "@/server/db";
import { requireRole } from "@/server/guard";
import { BOARD_ROLES } from "./pipeline";
import { parseEvidenceItems } from "./evidence-status";

export async function getRanking(jobId: string): Promise<Ranked[]> {
  await requireRole(...BOARD_ROLES);
  const apps = await db.application.findMany({
    where: { jobId, stage: { in: ["APPLIED", "SCREEN", "INTERVIEW", "OFFER"] }, rejectionReason: null },
    select: {
      id: true, createdAt: true, candidate: { select: { name: true } },
      evaluations: { orderBy: { createdAt: "desc" }, take: 1, select: { criteria: true } },
      aiInterview: { select: { state: true, assessment: true } },
      scorecards: { select: { recommendation: true } },
    },
  });
  return rankApplicants(apps.map((a) => {
    const crit = (a.aiInterview?.state === "COMPLETED" ? (a.aiInterview.assessment as { criteria?: { evidenced?: boolean }[] } | null)?.criteria : null) ?? null;
    return {
      id: a.id, name: a.candidate.name, appliedAt: a.createdAt.getTime(),
      evidence: a.evaluations[0] ? parseEvidenceItems(a.evaluations[0].criteria) : null,
      interview: crit ? { evidenced: crit.filter((c) => c.evidenced).length, total: crit.length } : null,
      scorecards: a.scorecards.map((s) => s.recommendation),
    };
  }));
}
