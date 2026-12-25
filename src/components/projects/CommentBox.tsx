"use client";
import { Send } from "lucide-react";
import { useState, useTransition } from "react";
import { addCommentAction } from "@/app/(app)/projects/actions";
import { fmtDateTime } from "@/lib/format";
import type { CommentView } from "@/server/projects";

export function CommentBox({ target, comments, title = "Discussion" }: { target: { projectId?: string; taskId?: string }; comments: CommentView[]; title?: string }) {
  const [body, setBody] = useState("");
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const post = () => start(async () => { const r = await addCommentAction(target, body); if (r.error) setError(r.error); else { setBody(""); setError(null); } });
  return (
    <section aria-label={title} className="flex flex-col gap-4">
      <h2 className="text-[17px] font-semibold text-ink">{title} <span className="font-normal text-muted tabular-nums">({comments.length})</span></h2>
      {comments.length ? <ol className="flex flex-col gap-3">{comments.map((c) => (
        <li key={c.id} className="rounded-card border border-line bg-surface p-3">
          <p className="flex flex-wrap items-baseline justify-between gap-2 text-[13px]"><span className="font-medium text-ink">{c.author.name}</span><time dateTime={c.createdAt} className="text-muted">{fmtDateTime(c.createdAt)}</time></p>
          <p className="mt-1 whitespace-pre-wrap break-words text-[15px] leading-6 text-ink">{c.body}</p>
        </li>))}</ol> : <p className="text-[14px] text-muted">No comments yet.</p>}
      <div className="flex flex-col gap-2">
        <label htmlFor={`c-${target.taskId ?? target.projectId}`} className="sr-only">Write a comment</label>
        <textarea id={`c-${target.taskId ?? target.projectId}`} value={body} onChange={(e) => setBody(e.target.value)} rows={3} maxLength={2000} placeholder="Write a comment" className="rounded-control border border-line bg-surface px-3 py-2 text-[15px]" />
        <button type="button" disabled={pending || !body.trim()} onClick={post} className="inline-flex h-10 w-fit items-center gap-2 rounded-control bg-action px-4 text-[15px] font-medium text-on-action hover:bg-action-hover disabled:bg-chip disabled:text-muted"><Send size={16} aria-hidden />{pending ? "Posting…" : "Post comment"}</button>
        {error ? <p role="alert" className="text-[13px] text-danger">{error}</p> : null}
      </div>
    </section>
  );
}
