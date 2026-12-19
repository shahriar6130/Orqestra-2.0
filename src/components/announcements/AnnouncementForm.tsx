"use client";
import { useActionState } from "react";
import { createAnnouncementAction, type AnnouncementState } from "@/app/(app)/announcements/actions";
import { BODY_MAX, TITLE_MAX } from "@/lib/announcement-limits";

const field = "w-full rounded-control border border-line bg-surface px-3 text-[15px] text-ink outline-none focus:border-brand";

export function AnnouncementForm({ needsApproval }: { needsApproval: boolean }) {
  const [state, action, pending] = useActionState<AnnouncementState, FormData>(createAnnouncementAction, {});
  return (
    <form action={action} className="flex max-w-[680px] flex-col gap-4">
      <div><label htmlFor="a-title" className="mb-1.5 block text-[13px] font-medium text-ink">Title</label><input id="a-title" name="title" required minLength={3} maxLength={TITLE_MAX} className={`${field} h-11`} /></div>
      <div><label htmlFor="a-body" className="mb-1.5 block text-[13px] font-medium text-ink">Announcement</label><textarea id="a-body" name="body" required minLength={5} maxLength={BODY_MAX} rows={8} className={`${field} py-2`} /></div>
      <p className="text-[14px] text-muted">{needsApproval ? "An admin reviews your announcement before everyone sees it." : "Everyone in the company sees this and gets an unread notification."}</p>
      {state.error ? <p role="alert" className="text-[13px] text-danger">{state.error}</p> : null}
      <button type="submit" disabled={pending} className="inline-flex h-11 w-fit items-center rounded-control bg-action px-5 text-[15px] font-medium text-on-action hover:bg-action-hover disabled:bg-chip disabled:text-muted">{pending ? "Posting…" : needsApproval ? "Submit for approval" : "Publish announcement"}</button>
    </form>
  );
}
