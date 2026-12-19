// Plan 5.3. One Event per change (Plan 3.4 rule 4). Owner: Person A.
import { db } from "@/server/db";
import { deliverWebhooks } from "@/server/webhooks";

export const EVENT_VERBS = [
  "user.invited",
  "user.signed_in",
  "user.deactivated",
  "user.reactivated",
  "user.reset_requested",
  "user.password_reset",
  "settings.updated",
  "employee.created",
  "employee.updated",
  "attendance.checked_out",
  "job.created",
  "job.updated",
  "job.published",
  "document.uploaded",
  "document.text_added",
  "organisation.setup",
  "attendance.checked_in",
  "leave.requested",
  "leave.decided",
  "exit.opened",
  "exit.task.updated",
  "exit.closed",
  "agent.compiled",
  "agent.published",
  "agent.run",
  "agent.proposal.created",
  "agent.proposal.decided",
  "application.created",
  "application.stage_changed",
  "interview.scheduled",
  "scorecard.added",
  "offer.created",
  "offer.updated",
  "offer.submitted",
  "offer.approval.decided",
  "offer.sent",
  "offer.accepted",
  "offer.declined",
  "evaluation.created",
  "evaluation.criterion.verified",
  "consent.granted",
  "consent.withdrawn",
  "briefing.sent",
  "leave.cancelled",
  "exit.successor.accepted",
  "data.exported",
  "data.anonymised",
  "retention.run",
  "user.oidc_linked",
  "task.assigned",
  "task.responded",
  "task.submitted",
  "task.reviewed",
  "announcement.published",
  "announcement.submitted",
  "announcement.decided",
  "candidate.registered",
  "ai_interview.started",
  "ai_interview.completed",
] as const;

export type EventVerb = (typeof EVENT_VERBS)[number];

export async function emit(
  actorId: string | null,
  verb: EventVerb,
  subjectType: string,
  subjectId: string,
  meta?: Record<string, unknown>,
) {
  const event = await db.event.create({
    data: { actorId, verb, subjectType, subjectId, meta: meta as never },
  });
  // Never blocks or fails the request. A no-op until M18.
  void deliverWebhooks(event).catch(() => {});
  return event;
}
