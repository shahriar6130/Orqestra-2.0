// Evidence-checked review on the candidate page (design.md 10.1, FR-M10-08 to -14). Owner: Person C.
// Coverage first, then one row per criterion. No score, bar, ranking or percentage anywhere.
import { Card } from "@/components/ui/Card";
import { AiTag } from "@/components/ui/Status";
import type { getLatestEvaluation } from "@/server/evidence";
import { coverage, coverageText } from "@/server/hiring/evidence-status";
import { EvidenceRow, type SourceDoc } from "./EvidenceRow";
import { RunEvidenceCheck } from "./RunEvidenceCheck";

type Evaluation = NonNullable<Awaited<ReturnType<typeof getLatestEvaluation>>>;

type Props = {
  applicationId: string;
  evaluation: Evaluation | null;
  documents: SourceDoc[];
  formatDate: (d: string | Date) => string;
  canEdit: boolean;
  canRun: { ok: true } | { ok: false; reason: string };
};

export function EvidencePanel({ applicationId, evaluation, documents, formatDate, canEdit, canRun }: Props) {
  const run = canEdit ? (
    canRun.ok ? (
      <RunEvidenceCheck applicationId={applicationId} again={Boolean(evaluation)} />
    ) : (
      <p className="max-w-[40ch] text-right text-[14px] text-muted">{canRun.reason}</p>
    )
  ) : null;

  if (!evaluation) {
    return (
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-[18px] font-semibold text-ink">Evidence</h2>
            <p className="mt-1 max-w-[60ch] text-muted">
              No evidence check yet. The check looks for a quote in the résumé for each job criterion. It never gives the candidate a score; it only shows the evidence.
            </p>
          </div>
          {run}
        </div>
      </Card>
    );
  }

  const cov = coverage(evaluation.criteria);
  const isFixture = evaluation.model.startsWith("fixture:");
  const weak = evaluation.criteria.filter((c) => c.status === "MISSING" || c.status === "NEEDS_VERIFICATION");

  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-[18px] font-semibold text-ink">Evidence</h2>
          <p className="mt-1 text-[28px] font-semibold leading-9 text-ink" aria-live="polite">
            {coverageText(cov)}
          </p>
          <p className="mt-1 text-[13px] text-muted">
            Checked {formatDate(evaluation.createdAt)} · {isFixture ? "Stored demo example (not model output)" : evaluation.model === "mock" ? `Mock AI output (not a real model), ${evaluation.promptVersion}` : `${evaluation.model}, ${evaluation.promptVersion}`}
          </p>
        </div>
        {run}
      </div>

      <ul className="mt-6">
        {evaluation.criteria.map((item) => (
          <EvidenceRow
            key={item.id}
            applicationId={applicationId}
            evaluationId={evaluation.id}
            item={item}
            source={documents.find((d) => d.id === item.sourceId) ?? null}
            verifiedLine={
              item.status === "VERIFIED" && item.verifiedAt
                ? `Verified by ${evaluation.verifierNames[item.verifiedById ?? ""] ?? "a reviewer"}, ${formatDate(item.verifiedAt)}`
                : null
            }
            canVerify={canEdit}
          />
        ))}
      </ul>

      <div className="mt-8 grid gap-6 border-t border-line pt-6 md:grid-cols-2">
        <section className="md:col-span-2">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-[15px] font-semibold text-ink">Summary</h3>
            <AiTag source={evaluation.promptVersion} />
          </div>
          <p className="mt-2 max-w-[75ch] text-ink">{evaluation.summary}</p>
        </section>
        <ListBlock title="Strengths" items={evaluation.strengths} />
        <ListBlock title="Concerns" items={evaluation.concerns} />
        {evaluation.questions.length > 0 ? (
          <section className="md:col-span-2">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-[15px] font-semibold text-ink">Interview questions</h3>
              <AiTag source={evaluation.promptVersion} />
            </div>
            <p className="mt-1 text-[14px] text-muted">
              {weak.length > 0
                ? `For the ${weak.length === 1 ? "criterion" : `${weak.length} criteria`} that ${weak.length === 1 ? "is" : "are"} missing or ${weak.length === 1 ? "needs" : "need"} checking. Ask every candidate the same questions.`
                : "Ask every candidate for this role the same questions."}
            </p>
            <ol className="mt-2 list-decimal space-y-1 pl-5 text-ink">
              {evaluation.questions.map((q, i) => (
                <li key={i}>{q}</li>
              ))}
            </ol>
          </section>
        ) : null}
      </div>
    </Card>
  );
}

function ListBlock({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) return null;
  return (
    <section>
      <h3 className="text-[15px] font-semibold text-ink">{title}</h3>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-ink">
        {items.map((s, i) => (
          <li key={i}>{s}</li>
        ))}
      </ul>
    </section>
  );
}
