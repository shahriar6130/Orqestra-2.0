import { PersonAvatar } from "@/components/employees/PersonAvatar";
// Pipeline board (M14, FR-M14-01, -05). Owner: Person C. One column per stage. Cards show the name, days in
// stage and evidence coverage as a count ("4 of 6 sourced"), never a percentage. The order is the recruiter's choice.
import Link from "next/link";
import { allowedMoves, SORT_LABEL, SORTS, type BoardCard, type SortKey } from "@/server/hiring/pipeline";
import { STAGES, STAGE_LABEL, type Stage } from "@/server/hiring/stages";
import { KanbanStageMove } from "./KanbanStageMove";

export function KanbanSort({ jobId, sort, base }: { jobId?: string; sort: SortKey; base?: string }) {
  return (
    <nav aria-label="Sort cards" className="flex flex-wrap items-center gap-2 text-[13px]">
      <span className="text-muted">Sort by</span>
      {SORTS.map((k) => (
        <Link
          key={k}
          href={`${base ?? `/hiring/jobs/${jobId}`}${(base ?? "").includes("?") ? "&" : "?"}sort=${k}`}
          aria-current={k === sort ? "true" : undefined} data-nav-swap
          className={`rounded-control border px-3 py-1 ${k === sort ? "border-brand-strong bg-brand-strong text-white" : "border-line text-ink"}`}
          scroll={false}
        >
          {SORT_LABEL[k]}
        </Link>
      ))}
    </nav>
  );
}

function KanbanCard({ card, jobId, canMove }: { card: BoardCard; jobId: string; canMove: boolean }) {
  const moveJobId = card.jobId ?? jobId;
  const options = canMove ? allowedMoves(card.stage).map((s) => ({ value: s, label: STAGE_LABEL[s] })) : [];
  return (
    <li className="group relative rounded-card border border-line bg-surface p-4 transition duration-fast ease-standard motion-safe:hover:-translate-y-0.5 hover:border-brand hover:shadow-[0_8px_20px_rgba(14,42,51,0.08)]">
      <div className="flex items-center gap-2.5">
        <PersonAvatar name={card.name} size={32} />
        <Link href={`/hiring/applications/${card.id}`} className="block min-w-0 font-medium text-ink after:absolute after:inset-0 after:content-[''] focus-visible:underline">
          {card.name}
        </Link>
      </div>
      {card.jobTitle ? <p className="mt-0.5 text-[13px] text-brand-strong">{card.jobTitle}</p> : null}
      <p className="mt-1 text-[13px] text-muted">
        {card.days === 0 ? "Moved today" : card.days === 1 ? "1 day in stage" : `${card.days} days in stage`}
      </p>
      <p className="mt-1 text-[13px] text-ink">{card.coverage ?? "Not checked yet"}</p>
      {card.stage === "REJECTED" && card.rejectionReason ? <p className="mt-1 text-[13px] text-muted">Reason: {card.rejectionReason}</p> : null}
      {options.length ? (
        <div className="relative z-10">
          <KanbanStageMove applicationId={card.id} jobId={moveJobId} name={card.name} options={options} />
        </div>
      ) : null}
    </li>
  );
}

export function KanbanBoard({ jobId, columns, canMove }: { jobId: string; columns: Record<Stage, BoardCard[]>; canMove: boolean }) {
  return (
    <div className="-mx-1 overflow-x-auto pb-2">
      <div className="grid min-w-[1080px] grid-cols-6 gap-3 px-1">
        {STAGES.map((s) => (
          <section key={s} aria-labelledby={`col-${s}`} className="rounded-card bg-tint/60 p-3">
            <h3 id={`col-${s}`} className="mb-3 flex items-center justify-between text-[12px] font-semibold uppercase tracking-[0.06em] text-muted">
              {STAGE_LABEL[s]}
              <span className="rounded-full bg-surface px-2 py-0.5 text-[12px] font-medium text-ink">{columns[s].length}</span>
            </h3>
            {columns[s].length === 0 ? (
              <p className="px-1 text-[13px] text-muted">None</p>
            ) : (
              <ul className="space-y-2">
                {columns[s].map((c) => (
                  <KanbanCard key={c.id} card={c} jobId={jobId} canMove={canMove} />
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
