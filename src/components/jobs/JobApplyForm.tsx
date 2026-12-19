"use client";
import Link from "next/link";
import { useState } from "react";
import { inputCls, labelCls, textareaCls } from "@/components/hiring/fields";

const MAX_BYTES = 5 * 1024 * 1024;

export function JobApplyForm({ jobId, notice, interview }: { jobId: string; notice: { version: string; body: string }; interview: boolean }) {
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); setError(null);
    const fd = new FormData(e.currentTarget);
    const file = fd.get("resume");
    if (file instanceof File && file.size > MAX_BYTES) return setError("The file is larger than 5 MB. Attach a smaller file.");
    setBusy(true);
    try {
      const res = await fetch("/api/jobs/apply", { method: "POST", body: fd });
      const data = (await res.json().catch(() => null)) as { ok: boolean; error?: string } | null;
      if (!data?.ok) return setError(data?.error ?? "We could not save this application. Please try again.");
      setDone(true);
    } catch { setError("The connection dropped. Check it and try again."); } finally { setBusy(false); }
  }

  if (done) {
    return (
      <div role="status" className="space-y-3">
        <p className="font-display text-[22px] text-ink">Application sent</p>
        <p className="text-[15px] text-ink">Thank you. We emailed you a confirmation.{interview ? " Your AI interview is ready whenever you are." : ""}</p>
        <Link href="/jobs/me" className="inline-flex h-11 items-center bg-action px-5 text-[15px] font-medium text-on-action hover:bg-action-hover">{interview ? "Go to my applications" : "See my applications"}</Link>
      </div>
    );
  }
  return (
    <form onSubmit={submit} className="space-y-4" encType="multipart/form-data">
      <input type="hidden" name="jobId" value={jobId} />
      <div><label className={labelCls} htmlFor="j-phone">Phone (optional)</label><input id="j-phone" name="phone" type="tel" maxLength={30} autoComplete="tel" className={inputCls} /></div>
      <div>
        <label className={labelCls} htmlFor="j-resume">Résumé (PDF or DOCX, up to 5 MB)</label>
        <input id="j-resume" name="resume" type="file" required accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          className="block w-full text-[14px] text-ink file:mr-3 file:h-10 file:border file:border-line file:bg-surface file:px-4 file:text-[14px] file:text-ink" />
      </div>
      <div><label className={labelCls} htmlFor="j-note">Cover note (optional)</label><textarea id="j-note" name="note" rows={4} maxLength={4000} className={textareaCls} /></div>
      <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden"><label htmlFor="j-website">Website</label><input id="j-website" name="website" type="text" tabIndex={-1} autoComplete="off" /></div>
      <section aria-labelledby="j-notice-h" className="border border-line bg-tint p-3">
        <h3 id="j-notice-h" className="text-[14px] font-medium text-ink">Privacy notice (version {notice.version})</h3>
        <div tabIndex={0} aria-labelledby="j-notice-h" className="mt-2 max-h-48 overflow-y-auto whitespace-pre-line text-[14px] leading-6 text-ink">{notice.body}</div>
      </section>
      <label className="flex items-start gap-2 text-[14px] text-ink"><input type="checkbox" name="consent" required className="mt-1" />I have read the notice and agree that you may process my application{interview ? ", including my written AI interview" : ""}.</label>
      {error ? <p role="alert" className="text-[14px] text-danger">{error}</p> : null}
      <button type="submit" disabled={busy} className="inline-flex h-11 w-full items-center justify-center bg-action px-5 text-[15px] font-medium text-on-action hover:bg-action-hover disabled:bg-chip disabled:text-muted">{busy ? "Sending…" : "Submit application"}</button>
    </form>
  );
}
