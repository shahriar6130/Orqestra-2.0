"use client";
// "Suggest criteria": adds drafts from the draft-criteria task to the editor (FR-M9-02). Owner: Person C.
// Issue #38: what the person already wrote is kept and sent to the model; suggestions are only added.
// Nothing is saved until the recruiter presses Save. The previous list can be restored with Undo.
import { Sparkles, Undo2 } from "lucide-react";
import { useState, useTransition } from "react";
import { suggestCriteriaAction } from "@/app/(app)/hiring/actions";
import { Button } from "@/components/ui/Button";
import { AiTag } from "@/components/ui/Status";
import type { EditableCriterion } from "./CriteriaEditor";

type Props = {
  jobTitle: string;
  description: string;
  current: EditableCriterion[];
  onDraft: (next: EditableCriterion[]) => void;
};

export function SuggestCriteria({ jobTitle, description, current, onDraft }: Props) {
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<{ text: string; ai: boolean } | null>(null);
  const [drafted, setDrafted] = useState<{ version: string; previous: EditableCriterion[] } | null>(null);
  const ready = jobTitle.trim().length >= 2 && description.trim().length >= 10;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-3">
        <Button
          variant="secondary"
          disabled={pending || !ready}
          leading={pending ? <span className="spinner-dark" aria-hidden /> : <Sparkles size={16} aria-hidden />}
          aria-describedby={!ready ? "suggest-why" : undefined}
          onClick={() => {
            setMessage(null);
            start(async () => {
              const written = current.filter((c) => c.label.trim());
              const r = await suggestCriteriaAction(jobTitle, description, written.map((c) => c.label.trim()));
              if (!r.ok) return setMessage({ text: r.error, ai: Boolean(r.aiUnavailable) });
              const have = new Set(written.map((c) => c.label.trim().toLowerCase()));
              const added = r.criteria.filter((c) => !have.has(c.label.toLowerCase())).map((c) => ({ label: c.label, must: c.must, kind: c.kind }));
              setDrafted({ version: r.promptVersion, previous: current });
              onDraft([...written, ...added]);
              setMessage({ text: added.length ? `Added ${added.length} suggestion${added.length === 1 ? "" : "s"} below. Your own ${written.length === 1 ? "criterion was" : "criteria were"} kept.` : "Nothing to add: your criteria already cover the description.", ai: true });
            });
          }}
        >
          {pending ? "Suggesting" : "Suggest criteria"}
        </Button>
        {!ready ? (
          <span id="suggest-why" className="text-[13px] text-muted">
            Add a title and description first.
          </span>
        ) : null}
        {drafted ? (
          <>
            <AiTag source={drafted.version} />
            <Button
              variant="secondary"
              leading={<Undo2 size={16} aria-hidden />}
              onClick={() => {
                onDraft(drafted.previous);
                setDrafted(null);
              }}
            >
              Undo
            </Button>
          </>
        ) : null}
      </div>
      {drafted ? (
        <p role="status" className="text-[14px] text-muted">
          Suggestions are drafts based on your description. Edit or remove them, then save. Nothing is saved until you do.
        </p>
      ) : null}
      {message ? (
        <p role={message.ai ? "status" : "alert"} className={`pop rounded-control px-3 py-2 text-[14px] ${message.ai ? "bg-tint text-ink" : "text-danger"}`}>
          {message.text}
        </p>
      ) : null}
    </div>
  );
}
