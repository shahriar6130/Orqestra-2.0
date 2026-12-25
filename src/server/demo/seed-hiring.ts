// Sample evidence checks, AI interviews and interviewer ratings for the demo applicants, so "Best evidence first" has
// something to order. Each person gets a fixed pattern, so the demo reads the same every time.
import type { Prisma, PrismaClient } from "@prisma/client";

type Status = "VERIFIED" | "SELF_REPORTED" | "NEEDS_VERIFICATION" | "MISSING";
const PATTERN: Record<string, { status: Status[]; interview?: boolean[]; ratings?: number[] }> = {
  "Mahin Alam": { status: ["VERIFIED", "SELF_REPORTED", "SELF_REPORTED"], interview: [true, true, true], ratings: [4, 3] },
  "Priyanka Das": { status: ["SELF_REPORTED", "SELF_REPORTED", "MISSING"], interview: [true, true, false] },
  "Rakib Hossain": { status: ["SELF_REPORTED", "MISSING", "NEEDS_VERIFICATION"] },
  "Sabrina Kabir": { status: ["NEEDS_VERIFICATION", "SELF_REPORTED", "MISSING"] },
  "Tuhin Mondal": { status: ["VERIFIED", "VERIFIED", "SELF_REPORTED"], interview: [true, true, true], ratings: [4, 4, 3] },
  "Nadia Sultana": { status: ["SELF_REPORTED", "SELF_REPORTED", "SELF_REPORTED"], ratings: [3] },
  "Asif Iqbal": { status: ["MISSING", "SELF_REPORTED", "MISSING"] },
};

export async function seedHiringEvidence(client: PrismaClient, apps: { appId: string; name: string; criteria: { id: string; label: string; must: boolean }[] }[], interviewerId: string): Promise<void> {
  for (const a of apps) {
    const p = PATTERN[a.name];
    if (!p) continue;
    const criteria = a.criteria.map((c, i) => {
      const status = p.status[i] ?? "MISSING";
      return { id: c.id, label: c.label, must: c.must, status, quote: status === "MISSING" ? null : `Sample evidence for: ${c.label.toLowerCase()}`, sourceType: status === "MISSING" ? null : "CV", sourceId: null, verifiedById: status === "VERIFIED" ? interviewerId : null, verifiedAt: status === "VERIFIED" ? new Date().toISOString() : null };
    });
    await client.aiEvaluation.create({ data: { applicationId: a.appId, model: "demo", promptVersion: "evaluate-v1", summary: "Sample evidence check for the demo.", strengths: [], concerns: [], questions: [], criteria: criteria as unknown as Prisma.InputJsonValue } });
    if (p.interview) {
      const assessment = { summary: "Sample AI interview for the demo.", criteria: a.criteria.map((c, i) => ({ id: c.id, label: c.label, must: c.must, evidenced: p.interview![i] ?? false, quote: null })), followUps: [], promptVersion: "demo" };
      await client.aiInterview.create({ data: { applicationId: a.appId, state: "COMPLETED", questionCount: 5, startedAt: new Date(Date.now() - 86_400_000), completedAt: new Date(Date.now() - 80_000_000), assessment: assessment as unknown as Prisma.InputJsonValue, model: "demo" } });
    }
    for (const rec of p.ratings ?? []) await client.scorecard.create({ data: { applicationId: a.appId, interviewerId, ratings: {}, recommendation: rec } });
  }
}
