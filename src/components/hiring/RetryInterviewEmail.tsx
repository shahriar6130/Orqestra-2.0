"use client";
import { useState, useTransition } from "react";
import { retryInterviewEmailAction } from "@/app/(app)/hiring/actions";

export function RetryInterviewEmail({ interviewId, applicationId }: { interviewId: string; applicationId: string }) {
  const [message, setMessage] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return <div>
    <button type="button" className="text-sm text-brand-strong underline" disabled={pending} onClick={() => start(async () => {
      const result = await retryInterviewEmailAction(interviewId, applicationId);
      setMessage(!result.ok ? result.error : result.warning ?? "The email service accepted the appointment email.");
    })}>Retry appointment email</button>
    <p className="text-xs text-muted">If an earlier attempt was accepted but its response was lost, retrying may send a duplicate.</p>
    {message ? <p role="status" className="text-sm">{message}</p> : null}
  </div>;
}
