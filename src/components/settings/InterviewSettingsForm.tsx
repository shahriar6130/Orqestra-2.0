"use client";
// The AI interview switches. Plain tick boxes, saved together.
import { useActionState, useState } from "react";
import { saveInterviewSettingsAction, type InterviewFormState } from "@/app/(app)/settings/interview-actions";
import type { InterviewSettings } from "@/server/interview-settings";

export function InterviewSettingsForm({ saved }: { saved: InterviewSettings }) {
  const [state, action, pending] = useActionState<InterviewFormState, FormData>(saveInterviewSettingsAction, {});
  const [v, setV] = useState(saved);
  const set = (k: keyof InterviewSettings) => (e: React.ChangeEvent<HTMLInputElement>) => setV((c) => ({ ...c, [k]: e.target.checked }));
  const row = "flex cursor-pointer items-start gap-3 py-3";
  const box = "mt-1 size-4";
  return (
    <form action={action} className="max-w-[760px]">
      <p className="mb-2 text-[14px] text-muted">What candidates can do in the AI interview. These apply to every job; each job still chooses whether it has an interview at all.</p>
      <div className="divide-y divide-line border-y border-line">
        <label className={row}><input type="checkbox" checked={v.enabled} onChange={set("enabled")} className={box} />
          <span><strong className="text-ink">AI interviews are on</strong><br /><span className="text-[14px] text-muted">Off: nobody is invited, the jobs site stops mentioning interviews, and anyone who opens an interview link is told it is switched off. Finished interviews stay readable.</span></span></label>
        <label className={`${row} ${v.enabled ? "" : "opacity-50"}`}><input type="checkbox" checked={v.voice} onChange={set("voice")} disabled={!v.enabled} className={box} />
          <span><strong className="text-ink">Answer by voice</strong><br /><span className="text-[14px] text-muted">Candidates can speak their answers. It runs in their own browser (Whisper), so no audio is uploaded. A one-time download of about 150 MB.</span></span></label>
        <label className={`${row} ${v.enabled && v.voice ? "" : "opacity-50"}`}><input type="checkbox" checked={v.readAloud} onChange={set("readAloud")} disabled={!v.enabled || !v.voice} className={box} />
          <span><strong className="text-ink">Interviewer reads the questions aloud</strong><br /><span className="text-[14px] text-muted">In voice mode the question is spoken as well as shown. Off: questions are only shown.</span></span></label>
        <label className={`${row} ${v.enabled ? "" : "opacity-50"}`}><input type="checkbox" checked={v.typing} onChange={set("typing")} disabled={!v.enabled} className={box} />
          <span><strong className="text-ink">Answer by typing</strong><br /><span className="text-[14px] text-muted">Candidates can type their answers. Off: voice only, and the answer box is read-only.</span></span></label>
      </div>
      {/* The values sent come from state, not from the boxes, so greyed-out or reset boxes can never change what is saved. */}
      {(["enabled", "voice", "typing", "readAloud"] as const).map((k) => (v[k] ? <input key={k} type="hidden" name={k} value="on" /> : null))}
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className="inline-flex h-11 items-center rounded-control bg-action px-5 text-[15px] font-medium text-on-action hover:bg-action-hover disabled:bg-chip disabled:text-muted">{pending ? "Saving…" : "Save interview settings"}</button>
        {state.error ? <p role="alert" className="text-[13px] text-danger">{state.error}</p> : null}
        {state.ok ? <p role="status" className="text-[13px] text-success">{state.ok}</p> : null}
      </div>
    </form>
  );
}
