"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useHydrated } from "@/lib/use-hydrated";
import { createJobAction, updateJobAction } from "@/app/(app)/hiring/actions";
import { Button } from "@/components/ui/Button";
import { StatusPill } from "@/components/ui/Status";
import { INTERVIEW_LANGUAGES, INTERVIEW_STYLES } from "@/lib/ai-interview";
import { interviewMinutes } from "@/lib/job-text";
import { protectedWarning } from "@/server/hiring/criteria";
import { CriteriaEditor, type EditableCriterion } from "./CriteriaEditor";
import { inputCls, labelCls, textareaCls } from "./fields";
import { SuggestCriteria } from "./SuggestCriteria";

type Initial = {
  id?: string;
  title: string;
  department: string;
  workMode: string;
  description: string;
  aiInterview?: boolean;
  aiInterviewQuestions?: number;
  aiInterviewInstructions?: string | null;
  aiInterviewLanguage?: string;
  aiInterviewStyle?: string;
  criteria: EditableCriterion[];
  status?: string;
};

const BLANK: Initial = {
  title: "", department: "", workMode: "onsite", description: "", aiInterview: true, aiInterviewQuestions: 5, aiInterviewInstructions: "", aiInterviewLanguage: "en", aiInterviewStyle: "standard",
  criteria: [{ label: "", must: false, kind: "technical" as const }, { label: "", must: false, kind: "other" as const }],
};

export function JobForm({ initial = BLANK, departments }: { initial?: Initial; departments: { id: string; name: string }[] }) {
  const ready = useHydrated();
  const router = useRouter();
  const [v, setV] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  const editing = Boolean(initial.id);
  const closed = initial.status === "CLOSED";
  const instructionWarning = v.aiInterviewInstructions ? protectedWarning(v.aiInterviewInstructions) : null;
  const hasWarning = v.criteria.some((c) => protectedWarning(c.label)) || Boolean(instructionWarning);

  const payload = () => ({
    title: v.title, department: v.department || undefined, workMode: v.workMode, description: v.description, aiInterview: v.aiInterview ?? true, aiInterviewQuestions: v.aiInterviewQuestions ?? 5,
    aiInterviewInstructions: (v.aiInterviewInstructions ?? "").trim() || undefined, aiInterviewLanguage: v.aiInterviewLanguage ?? "en", aiInterviewStyle: v.aiInterviewStyle ?? "standard",
    criteria: v.criteria.filter((c) => c.label.trim()).map((c) => ({ id: c.id, label: c.label, must: c.must, kind: c.kind ?? "other" })),
  });

  const save = () =>
    start(async () => {
      setError(null);
      setSaved(false);
      if (!editing) {
        const r = await createJobAction(payload());
        if (!r.ok) setError(r.error);
        else router.push("/hiring");
        return;
      }
      const r = await updateJobAction(initial.id!, payload());
      if (!r.ok) setError(r.error);
      else {
        setSaved(true);
        router.refresh();
      }
    });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <fieldset disabled={!ready || pending} className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className={labelCls} htmlFor="title">Job title</label>
          <input id="title" className={inputCls} value={v.title} maxLength={120} required disabled={closed} onChange={(e) => setV({ ...v, title: e.target.value })} />
        </div>
        <div>
          <label className={labelCls} htmlFor="department">Department</label>
          <select id="department" className={inputCls} value={v.department} disabled={closed} onChange={(e) => setV({ ...v, department: e.target.value })}><option value="">Select department</option>{initial.department && !departments.some((d) => d.name === initial.department) ? <option value={initial.department}>{initial.department} (previous)</option> : null}{departments.map((d) => <option key={d.id} value={d.name}>{d.name}</option>)}</select>
        </div>
        <div>
          <label className={labelCls} htmlFor="workMode">Work mode</label>
          <select id="workMode" className={inputCls} value={v.workMode} disabled={closed} onChange={(e) => setV({ ...v, workMode: e.target.value })}>
            <option value="onsite">On site</option>
            <option value="hybrid">Hybrid</option>
            <option value="remote">Remote</option>
          </select>
        </div>
        <div className="sm:col-span-2">
          <label className={labelCls} htmlFor="description">Description</label>
          <textarea id="description" rows={5} className={textareaCls} value={v.description} required disabled={closed} onChange={(e) => setV({ ...v, description: e.target.value })} />
        </div>
        <fieldset className="space-y-4 border border-line p-4 sm:col-span-2" disabled={closed}>
          <legend className="px-2 text-[15px] font-medium text-ink">AI interview</legend>
          <label className="flex items-center gap-2 text-[15px] text-ink"><input type="checkbox" checked={v.aiInterview ?? true} onChange={(e) => setV({ ...v, aiInterview: e.target.checked })} />Invite people who apply on the Jobs page to an AI interview (typed or spoken)</label>
          {(v.aiInterview ?? true) ? (
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className={labelCls} htmlFor="ai-length">How long</label>
                <select id="ai-length" className={inputCls} value={v.aiInterviewQuestions ?? 5} onChange={(e) => setV({ ...v, aiInterviewQuestions: Number(e.target.value) })}>
                  {[3, 4, 5, 6, 7, 8, 9, 10].map((n) => <option key={n} value={n}>About {interviewMinutes(n)} minutes ({n} questions)</option>)}
                </select>
              </div>
              <div>
                <label className={labelCls} htmlFor="ai-language">Language</label>
                <select id="ai-language" className={inputCls} value={v.aiInterviewLanguage ?? "en"} onChange={(e) => setV({ ...v, aiInterviewLanguage: e.target.value })}>
                  {INTERVIEW_LANGUAGES.map(([key, name]) => <option key={key} value={key}>{name}</option>)}
                </select>
              </div>
              <div>
                <label className={labelCls} htmlFor="ai-style">How tough</label>
                <select id="ai-style" className={inputCls} value={v.aiInterviewStyle ?? "standard"} onChange={(e) => setV({ ...v, aiInterviewStyle: e.target.value })}>
                  {INTERVIEW_STYLES.map(([key, name]) => <option key={key} value={key}>{name}</option>)}
                </select>
              </div>
              <div className="sm:col-span-3">
                <label className={labelCls} htmlFor="ai-instructions">Instructions for the AI interviewer (optional)</label>
                <textarea id="ai-instructions" rows={4} maxLength={1500} className={textareaCls} value={v.aiInterviewInstructions ?? ""} onChange={(e) => setV({ ...v, aiInterviewInstructions: e.target.value })}
                  placeholder="For example: Focus on handling customer complaints and on written English. Ask for one real example per answer. Do not ask about salary." />
                <div className="mt-1 flex flex-wrap justify-between gap-2 text-[13px] text-muted">
                  <span>The AI follows this for what to ask and how. It never asks about age, religion, family, health or other personal traits, whatever is written here.</span>
                  <span className="tabular-nums">{(v.aiInterviewInstructions ?? "").length} / 1,500</span>
                </div>
                {instructionWarning ? <p role="alert" className="mt-1 text-[14px] text-danger">{instructionWarning}</p> : null}
              </div>
            </div>
          ) : null}
        </fieldset>
      </div>

      {!closed ? (
        <SuggestCriteria
          jobTitle={v.title}
          description={v.description}
          current={v.criteria}
          onDraft={(criteria) => setV((prev) => ({ ...prev, criteria }))}
        />
      ) : null}
      <CriteriaEditor value={v.criteria} onChange={(criteria) => setV({ ...v, criteria })} />

      {error ? <p role="alert" className="text-[14px] text-danger">{error}</p> : null}
      {saved ? <StatusPill tone="success">Saved</StatusPill> : null}

      {!closed ? (
        <div className="flex flex-wrap gap-3">
          <Button type="submit" disabled={pending || hasWarning}>{editing ? "Save changes" : "Create job"}</Button>
        </div>
      ) : null}
      </fieldset>
    </form>
  );
}
