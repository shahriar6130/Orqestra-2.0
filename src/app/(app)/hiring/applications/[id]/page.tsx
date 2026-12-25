import { PersonAvatar } from "@/components/employees/PersonAvatar";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { AlertTriangle, FileText } from "lucide-react";
import { AiInterviewPanel } from "@/components/hiring/AiInterviewPanel";
import { EvidencePanel } from "@/components/hiring/EvidencePanel";
import { InterviewForm } from "@/components/hiring/InterviewForm";
import { RetryInterviewEmail } from "@/components/hiring/RetryInterviewEmail";
import { KanbanStageMove } from "@/components/hiring/KanbanStageMove";
import { OfferPanel } from "@/components/hiring/OfferPanel";
import { OfferLetterPanel } from "@/components/hiring/OfferLetterPanel";
import { SlotOfferForm } from "@/components/hiring/SlotOfferForm";
import { letterData } from "@/server/hiring/offer-letter";
import { slotStatus } from "@/server/hiring/slots";
import { db } from "@/server/db";
import { PortalLinkButton } from "@/components/hiring/PortalLinkButton";
import { ScorecardForm } from "@/components/hiring/ScorecardForm";
import { PasteTextForm } from "@/components/hiring/PasteTextForm";
import { StageChip } from "@/components/hiring/StageChip";
import { Card } from "@/components/ui/Card";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusPill } from "@/components/ui/Status";
import { getSignedInUser } from "@/server/current-user";
import { getLatestEvaluation, hasActiveConsent, EVIDENCE_MSG } from "@/server/evidence";
import { interviewForRecruiter } from "@/server/hiring/ai-interview";
import { orRedirect } from "@/server/hiring/access";
import { getApplication } from "@/server/hiring/documents";
import { formatDhaka } from "@/server/hiring/format";
import { MSG, textStateOf } from "@/server/hiring/intake";
import { interviewerLoad, listInterviews, MODE_LABEL } from "@/server/hiring/interviews";
import { employeePrefillUrl, getOffer, offerSteps } from "@/server/hiring/offers";
import { allowedMoves } from "@/server/hiring/pipeline";
import { listScorecards, RATING_LABEL, RECOMMENDATION_LABEL } from "@/server/hiring/scorecards";
import { STAGE_LABEL, type Stage } from "@/server/hiring/stages";

export const instant = false;

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const app = await orRedirect(() => getApplication(id));
  if (!app) notFound();
  const user = await getSignedInUser();
  const role = user?.role;
  const canEdit = role === "ADMIN" || role === "SUPER_ADMIN";
  const [evaluation, interviews, scorecards, people, offer, aiInterview] = await Promise.all([
    getLatestEvaluation(id),
    listInterviews(id),
    listScorecards(id),
    canEdit ? interviewerLoad() : Promise.resolve([]),
    getOffer(id),
    interviewForRecruiter(id),
  ]);
  const moves = canEdit ? allowedMoves(app.stage as Stage).map((s) => ({ value: s, label: STAGE_LABEL[s] })) : [];
  const critLabel = Object.fromEntries(scorecards.criteria.map((c) => [c.id, c.label]));
  const open = app.stage !== "REJECTED" && app.stage !== "HIRED";
  const hasText = app.documents.some((d) => d.text && d.text.trim().length > 0);
  const canRun = !hasActiveConsent(app.consents)
    ? { ok: false as const, reason: EVIDENCE_MSG.noConsent }
    : !hasText
      ? { ok: false as const, reason: EVIDENCE_MSG.noText }
      : { ok: true as const };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-4"><PersonAvatar name={app.candidate.name} size={56} /><div className="min-w-0 flex-1"><PageHeader title={app.candidate.name} /></div></div>
        <StageChip stage={app.stage} />
      </div>

      <Card>
        <dl className="grid gap-x-8 gap-y-3 text-[15px] sm:grid-cols-2">
          <div><dt className="text-[13px] text-muted">Job</dt><dd><Link className="text-ink underline" href={`/hiring/jobs/${app.job.id}`}>{app.job.title}</Link></dd></div>
          <div><dt className="text-[13px] text-muted">Applied</dt><dd className="text-ink">{formatDhaka(app.createdAt, true)}</dd></div>
          <div><dt className="text-[13px] text-muted">Email</dt><dd className="text-ink">{app.candidate.email}</dd></div>
          <div><dt className="text-[13px] text-muted">Phone</dt><dd className="text-ink">{app.candidate.phone ?? "Not given"}</dd></div>
          <div><dt className="text-[13px] text-muted">Source</dt><dd className="text-ink">{app.source ?? "Not recorded"}</dd></div>
          {app.stage === "REJECTED" && app.rejectionReason ? (
            <div><dt className="text-[13px] text-muted">Rejection reason</dt><dd className="text-ink">{app.rejectionReason}</dd></div>
          ) : null}
        </dl>
        {moves.length ? (
          <div className="mt-4 max-w-xs">
            <p className="text-[13px] text-muted">Stage</p>
            <KanbanStageMove applicationId={app.id} jobId={app.job.id} name={app.candidate.name} options={moves} />
          </div>
        ) : null}
        {canEdit ? (
          <div className="mt-4 border-t border-line pt-4">
            <PortalLinkButton applicationId={app.id} />
          </div>
        ) : null}
      </Card>

      <Card>
        <h2 className="mb-3 text-[18px] font-semibold text-ink">Consent</h2>
        {app.consents.length === 0 ? (
          <StatusPill tone="danger">No consent on record</StatusPill>
        ) : (
          <ul className="space-y-2">
            {app.consents.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-3 text-[15px] text-ink">
                {c.withdrawnAt ? <StatusPill tone="danger">Withdrawn {formatDhaka(c.withdrawnAt)}</StatusPill> : <StatusPill tone="success">Granted</StatusPill>}
                <span>{formatDhaka(c.grantedAt, true)}</span>
                <span className="text-muted">Purpose: {c.purpose}. Notice version {c.noticeVersion}.</span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <EvidencePanel
        applicationId={app.id}
        evaluation={evaluation}
        documents={app.documents.map((d) => ({ id: d.id, filename: d.filename, text: d.text }))}
        formatDate={(d) => formatDhaka(d, true)}
        canEdit={canEdit}
        canRun={canRun}
      />

      {aiInterview ? <AiInterviewPanel interview={aiInterview} when={aiInterview.completedAt ? formatDhaka(new Date(aiInterview.completedAt), true) : null} /> : null}

      <Card>
        <h2 className="mb-3 text-[18px] font-semibold text-ink">Interviews</h2>
        {interviews.length === 0 ? (
          <p className="text-[15px] text-muted">No interviews scheduled.</p>
        ) : (
          <ul className="space-y-2">
            {interviews.map((iv) => (
              <li key={iv.id} className="space-y-2 text-[15px] text-ink">
                <span>
                  {formatDhaka(iv.scheduledAt, true)} · {MODE_LABEL[iv.mode as keyof typeof MODE_LABEL] ?? iv.mode} · {iv.interviewers.join(", ")}
                </span>
                {canEdit || (user?.id && iv.interviewerIds.includes(user!.id)) ? (
                  <a href={`/api/interviews/${iv.id}/ics`} className="text-[14px] text-brand-strong underline">Add to calendar (.ics)</a>
                ) : null}
                {iv.meetingDetails ? <p>Meeting details: {iv.meetingDetails}</p> : null}
                <p className="text-sm text-muted">Feedback: {iv.feedback.map((f) => `${f.name} — ${f.submitted ? "submitted" : "awaiting scorecard"}`).join(", ")}</p>
                <p className="text-sm text-muted">Candidate email: {iv.mailStatus === "SENT" ? "accepted by the email service" : iv.mailStatus === null ? "not tracked for this older interview" : iv.mailStatus === "SENDING" ? "attempt in progress or awaiting retry" : "not confirmed"}</p>
                {canEdit && iv.mailStatus && iv.mailStatus !== "SENT" ? <RetryInterviewEmail interviewId={iv.id} applicationId={app.id} /> : null}
              </li>
            ))}
          </ul>
        )}
        {canEdit && open ? (
          <div className="mt-6 border-t border-line pt-5">
            <h3 className="mb-3 text-[15px] font-semibold text-ink">Schedule an interview</h3>
            <InterviewForm applicationId={app.id} people={people} />
          </div>
        ) : null}
        {canEdit && open ? (
          <div className="mt-6 border-t border-line pt-5">
            <h3 className="mb-3 text-[15px] font-semibold text-ink">Or let the candidate choose the time</h3>
            <SlotOfferForm applicationId={app.id} people={people} status={await slotStatus(app.id)} />
          </div>
        ) : null}
      </Card>

      {offer || app.stage === "OFFER" ? (
        <Card>
          <h2 className="mb-4 text-[18px] font-semibold text-ink">Offer</h2>
          <OfferPanel
            applicationId={app.id}
            offer={offer}
            steps={offer ? offerSteps(offer.state) : []}
            canCreate={canEdit && app.stage === "OFFER"}
            canInvite={role === "SUPER_ADMIN"}
            acceptedPrefill={offer?.state === "ACCEPTED" && app.stage === "HIRED" ? employeePrefillUrl({ name: app.candidate.name, email: app.candidate.email, title: app.job.title }) : undefined}
            createHint={app.stage === "OFFER" ? "No offer yet. A recruiter makes the draft." : null}
          />
          {offer && canEdit ? await (async () => {
            const [l, row] = await Promise.all([letterData(app.id), db.offer.findUnique({ where: { applicationId: app.id }, select: { id: true } })]);
            return l && row ? <OfferLetterPanel applicationId={app.id} letter={{ offerId: row.id, state: l.state, startDate: l.startDate, validUntil: l.validUntil, terms: l.terms, signedName: l.signedName, signedAt: l.signedAt, declineReason: l.declineReason }} /> : null;
          })() : null}
        </Card>
      ) : null}

      <Card>
        <h2 className="mb-3 text-[18px] font-semibold text-ink">Scorecards</h2>
        {scorecards.cards.length === 0 ? <p className="text-[15px] text-muted">No scorecards yet.</p> : null}
        <ul className="space-y-4">
          {scorecards.cards.map((c) => (
            <li key={c.id} className="rounded-control border border-line p-4">
              <p className="flex flex-wrap items-center justify-between gap-2 text-[15px] text-ink">
                <span className="font-medium">{c.interviewerName}</span>
                <span className="text-[13px] text-muted">{formatDhaka(c.createdAt, true)}</span>
              </p>
              <dl className="mt-2 grid gap-1 text-[14px]">
                {Object.entries(c.ratings).map(([cid, n]) => (
                  <div key={cid} className="flex justify-between gap-3">
                    <dt className="text-ink">{critLabel[cid] ?? "Removed criterion"}</dt>
                    <dd className="shrink-0 text-muted">{n} · {RATING_LABEL[n] ?? ""}</dd>
                  </div>
                ))}
                <div className="flex justify-between gap-3 border-t border-line pt-1">
                  <dt className="font-medium text-ink">Recommendation</dt>
                  <dd className="shrink-0 font-medium text-ink">{c.recommendation} · {RECOMMENDATION_LABEL[c.recommendation] ?? ""}</dd>
                </div>
              </dl>
              {c.notes ? <p className="mt-2 whitespace-pre-line text-[14px] text-ink">{c.notes}</p> : null}
            </li>
          ))}
        </ul>
        {scorecards.canAdd && scorecards.criteria.length > 0 ? (
          <div className="mt-6 border-t border-line pt-5">
            <h3 className="mb-3 text-[15px] font-semibold text-ink">Add your scorecard</h3>
            <ScorecardForm applicationId={app.id} criteria={scorecards.criteria} ratingLabels={RATING_LABEL} recommendationLabels={RECOMMENDATION_LABEL} />
          </div>
        ) : null}
      </Card>

      <section className="space-y-4">
        <h2 className="text-[18px] font-semibold text-ink">Documents</h2>
        {app.documents.length === 0 ? <Card><p className="text-ink">No documents.</p></Card> : null}
        {app.documents.map((d) => {
          const state = d.kind === "resume" ? textStateOf(d.text) : "ok";
          return (
            <Card key={d.id}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-2 font-medium text-ink">
                  <FileText size={16} aria-hidden /> {d.filename}
                </span>
                <span className="text-[13px] text-muted">
                  {d.kind === "resume" ? "Résumé" : d.kind === "cover" ? "Cover note" : "Other"} · {d._count.chunks} text chunks · {formatDhaka(d.createdAt)}
                </span>
              </div>
              {state !== "ok" ? (
                <p role="status" className="mt-3 flex items-start gap-2 text-[14px] text-warning">
                  <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden />
                  {state === "failed" ? MSG.textFailed : MSG.lowText}
                </p>
              ) : null}
              {d.text ? (
                <pre tabIndex={0} aria-label={`Text of ${d.filename}`} className="mt-3 max-h-80 overflow-y-auto whitespace-pre-wrap rounded-control bg-tint p-4 font-sans text-[14px] text-ink">{d.text}</pre>
              ) : null}
              {canEdit && state !== "ok" ? <PasteTextForm documentId={d.id} hasText={Boolean(d.text)} /> : null}
            </Card>
          );
        })}
      </section>
    </div>
  );
}
