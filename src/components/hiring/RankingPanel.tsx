import Link from "next/link";
import { Info } from "lucide-react";
import type { Ranked } from "@/lib/ranking";
import { Card } from "@/components/ui/Card";

const TIER: Record<Ranked["tier"], { label: string; cls: string }> = {
  strong: { label: "Strong evidence", cls: "border-success text-success" },
  possible: { label: "Some gaps", cls: "border-warning text-ink" },
  gaps: { label: "Many gaps", cls: "border-danger text-danger" },
  unchecked: { label: "Not checked", cls: "border-line text-muted" },
};

/** Applicants in "best evidence first" order, each with the reasons. Advisory only. */
export function RankingPanel({ rows }: { rows: Ranked[] }) {
  if (rows.length < 2) return null;
  if (rows.every((r) => r.tier === "unchecked")) return (
    <Card><h2 className="text-[18px] font-semibold text-ink">Best evidence first</h2><p className="mt-1 text-[14px] text-muted">Once you run the evidence check on applications, they are put in order here with the reasons. Open an application and press the evidence check.</p></Card>
  );
  return (
    <Card>
      <h2 className="text-[18px] font-semibold text-ink">Best evidence first</h2>
      <p className="mt-1 flex items-start gap-2 text-[14px] text-muted"><Info size={16} className="mt-0.5 shrink-0" aria-hidden />Ordered only by the evidence against this job&apos;s own criteria: the CV check, the AI interview and interviewers&apos; ratings. There is no score, and nothing about the person is used. It is a starting point for your reading; a person decides who moves on.</p>
      <ol className="mt-4 divide-y divide-line border-t border-line">
        {rows.map((r) => (
          <li key={r.id} className="grid gap-2 py-3.5 sm:grid-cols-[2.5rem_1fr_auto] sm:items-start">
            <span className="text-[20px] font-semibold tabular-nums text-muted" aria-label={`Position ${r.position}`}>{r.position}</span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <Link href={`/hiring/applications/${r.id}`} className="text-[16px] font-medium text-ink underline-offset-2 hover:underline">{r.name}</Link>
                <span className={`rounded-full border px-2.5 py-0.5 text-[12px] ${TIER[r.tier].cls}`}>{TIER[r.tier].label}</span>
                {r.tied ? <span className="rounded-full border border-line px-2.5 py-0.5 text-[12px] text-muted">Too close to call</span> : null}
              </div>
              <ul className="mt-1.5 grid gap-0.5 text-[14px] text-ink">{r.reasons.map((x, i) => <li key={i}>{x}</li>)}</ul>
              {r.gaps.length ? <p className="mt-1 text-[14px] text-danger">Missing must-have: {r.gaps.join(", ")}.</p> : null}
              {r.toVerify.length ? <p className="mt-0.5 text-[14px] text-muted">Needs checking: {r.toVerify.join(", ")}.</p> : null}
            </div>
            <span className="text-[13px] text-muted sm:text-right">{r.confidence === "high" ? "3 kinds of evidence" : r.confidence === "medium" ? "2 kinds of evidence" : "Little evidence yet"}</span>
          </li>
        ))}
      </ol>
    </Card>
  );
}
