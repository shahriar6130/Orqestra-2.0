"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useHydrated } from "@/lib/use-hydrated";
import { Send } from "lucide-react";
import { createJobAction, publishJobAction, updateJobAction } from "@/app/(app)/hiring/actions";
import { Button } from "@/components/ui/Button";
import { StatusPill } from "@/components/ui/Status";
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
  criteria: EditableCriterion[];
  status?: string;
};

const BLANK: Initial = {
  title: "", department: "", workMode: "onsite", description: "", aiInterview: true, aiInterviewQuestions: 5,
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
  const hasWarning = v.criteria.some((c) => protectedWarning(c.label));

  const payload = () => ({
    title: v.title, department: v.department || undefined, workMode: v.workMode, description: v.description, aiInterview: v.aiInterview ?? true, aiInterviewQuestions: v.aiInterviewQuestions ?? 5,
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

  const publish = () =>
    start(async () => {
      setError(null);
      const saveResult = await updateJobAction(initial.id!, payload());
      if (!saveResult.ok) return setError(saveResult.error);
      const r = await publishJobAction(initial.id!);
      if (!r.ok) setError(r.error);
      else router.refresh();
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
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 sm:col-span-2">
          <label className="flex items-center gap-2 text-[15px] text-ink"><input type="checkbox" checked={v.aiInterview ?? true} disabled={closed} onChange={(e) => setV({ ...v, aiInterview: e.target.checked })} />Invite people who apply on the Jobs page to a written AI interview</label>
          {(v.aiInterview ?? true) ? <label className="flex items-center gap-2 text-[15px] text-ink">Questions<input type="number" min={3} max={10} value={v.aiInterviewQuestions ?? 5} disabled={closed} onChange={(e) => setV({ ...v, aiInterviewQuestions: Number(e.target.value) })} className={`${inputCls} !w-20`} aria-label="Number of interview questions" /></label> : null}
        </div>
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
          <Button type="submit" disabled={pending || hasWarning}>
            {editing ? "Save changes" : "Create job"}
          </Button>
          {editing && initial.status === "DRAFT" ? (
            <Button variant="secondary" leading={<Send size={16} aria-hidden />} disabled={pending || hasWarning} onClick={publish}>
              Publish
            </Button>
          ) : null}
        </div>
      ) : null}
      </fieldset>
    </form>
  );
}
