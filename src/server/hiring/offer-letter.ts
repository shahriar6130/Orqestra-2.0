// The offer letter: details HR adds, the PDF, and the candidate's own answer (accept with their typed full name, or
// decline). A typed name is a record of agreement, not a qualified electronic signature; the letter says so.
import { z } from "zod";
import { db } from "@/server/db";
import { emit } from "@/server/events";
import { requireRole } from "@/server/guard";
import { sendMail } from "@/server/mail";
import { publicPortalBase } from "@/server/public-portal-url";
import { Doc } from "@/server/pdf";
import { formatAmount, prismaOfferStore } from "./offers";

export class LetterError extends Error {}
const ymd = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);
const dayEnd = (d: Date) => new Date(d.getTime() + 86_400_000 - 6 * 3_600_000); // the last moment of that day in Dhaka

export const letterInput = z.object({
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a valid start date.").or(z.literal("")),
  validUntil: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a valid reply-by date.").or(z.literal("")),
  terms: z.string().trim().max(4000, "Keep the terms under 4000 characters."),
});

export async function saveLetterDetails(offerId: string, raw: unknown): Promise<{ ok: true } | { ok: false; error: string }> {
  const me = await requireRole("ADMIN", "SUPER_ADMIN");
  const p = letterInput.safeParse(raw);
  if (!p.success) return { ok: false, error: p.error.issues[0]?.message ?? "Check the details." };
  const offer = await db.offer.findUnique({ where: { id: offerId }, select: { state: true } });
  if (!offer) return { ok: false, error: "This offer could not be found." };
  if (offer.state !== "DRAFT" && offer.state !== "APPROVED") return { ok: false, error: "The letter cannot change once it has been sent." };
  const start = p.data.startDate ? new Date(`${p.data.startDate}T00:00:00Z`) : null; const until = p.data.validUntil ? new Date(`${p.data.validUntil}T00:00:00Z`) : null;
  if (start && Number.isNaN(start.getTime())) return { ok: false, error: "Use a valid start date." };
  if (until && Number.isNaN(until.getTime())) return { ok: false, error: "Use a valid reply-by date." };
  if (start && until && until > start) return { ok: false, error: "The reply-by date must be before the start date." };
  await db.offer.update({ where: { id: offerId }, data: { startDate: start, validUntil: until, terms: p.data.terms || null } });
  await emit(me.id, "offer.updated", "Offer", offerId, { letter: true });
  return { ok: true };
}

export type LetterData = {
  applicationId: string; state: string; organisation: string; candidateName: string; jobTitle: string; department: string | null; amountText: string;
  startDate: string | null; validUntil: string | null; terms: string | null; sentAt: string | null; signedName: string | null; signedAt: string | null; declineReason: string | null;
};

export async function letterData(applicationId: string): Promise<LetterData | null> {
  const [o, org] = await Promise.all([
    db.offer.findUnique({ where: { applicationId }, include: { application: { select: { candidate: { select: { name: true } }, job: { select: { title: true, department: true } } } } } }),
    db.organisation.findFirst({ select: { name: true } }),
  ]);
  if (!o) return null;
  return {
    applicationId, state: o.state, organisation: org?.name ?? "Orqestra", candidateName: o.application.candidate.name, jobTitle: o.application.job.title, department: o.application.job.department,
    amountText: o.amount ? `${formatAmount(o.amount.toString(), o.currency)} per month` : "To be confirmed", startDate: ymd(o.startDate), validUntil: ymd(o.validUntil), terms: o.terms, sentAt: o.sentAt?.toISOString() ?? null,
    signedName: o.signedName, signedAt: o.signedAt?.toISOString() ?? null, declineReason: o.declineReason,
  };
}

export async function offerLetterPdf(d: LetterData): Promise<Uint8Array> {
  const pdf = await Doc.create({ title: `Offer letter ${d.jobTitle}`, footer: `${d.organisation}  |  Offer of employment for ${d.candidateName}` });
  pdf.letterhead(d.organisation, "Offer of employment");
  pdf.paragraph(d.sentAt ? d.sentAt.slice(0, 10) : new Date().toISOString().slice(0, 10), { muted: true });
  pdf.paragraph(`Dear ${d.candidateName},`);
  pdf.paragraph(`We are pleased to offer you the position of ${d.jobTitle}${d.department ? ` in ${d.department}` : ""} at ${d.organisation}. This letter sets out the main terms of the offer.`);
  pdf.heading("The offer");
  pdf.pairs([["Position", d.jobTitle], ...(d.department ? [["Department", d.department] as [string, string]] : []), ["Pay", d.amountText], ["Start date", d.startDate ?? "To be agreed with HR"], ["Please reply by", d.validUntil ?? "As soon as you can"]]);
  if (d.terms) { pdf.heading("Other terms"); pdf.paragraph(d.terms); }
  pdf.paragraph("This offer depends on the checks and documents your contract describes. Please reply through the My applications page on our jobs site: you can accept by typing your full name, or decline.", { muted: true });
  pdf.paragraph("Kind regards,");
  pdf.paragraph(`The hiring team at ${d.organisation}`);
  if (d.signedName && d.signedAt) { pdf.heading("Accepted"); pdf.pairs([["Typed name", d.signedName], ["Date", d.signedAt.replace("T", " ").slice(0, 16) + " UTC"]]); pdf.paragraph("The candidate typed their full name to accept this offer. This records agreement; it is not a qualified electronic signature.", { muted: true }); }
  else if (d.state === "DECLINED") { pdf.heading("Declined"); pdf.paragraph(d.declineReason ? `The candidate declined: ${d.declineReason}` : "The candidate declined this offer."); }
  else pdf.signature(`${d.candidateName}   Date`);
  return pdf.bytes();
}

/** The email that goes out when HR marks the offer as sent. */
export async function sendOfferEmail(applicationId: string): Promise<{ sent: boolean }> {
  const d = await letterData(applicationId);
  const a = await db.application.findUnique({ where: { id: applicationId }, select: { candidate: { select: { email: true } } } });
  if (!d || !a) return { sent: false };
  await db.offer.updateMany({ where: { applicationId, sentAt: null }, data: { sentAt: new Date() } });
  const r = await sendMail(a.candidate.email, `Your offer from ${d.organisation}: ${d.jobTitle}`, [
    `Dear ${d.candidateName},`, "", `We are delighted to offer you the position of ${d.jobTitle} at ${d.organisation}.`, "", "Read the offer letter and reply here (accept or decline):", `${await publicPortalBase()}/jobs/me`, ...(d.validUntil ? ["", `Please reply by ${d.validUntil}.`] : []), "", "Kind regards,", `The hiring team at ${d.organisation}`,
  ].join("\n")).catch(() => ({ sent: false }));
  return { sent: r.sent };
}

export type CandidateOffer = { applicationId: string; jobTitle: string; organisation: string; state: "SENT" | "ACCEPTED" | "DECLINED"; amountText: string; startDate: string | null; validUntil: string | null; terms: string | null; expired: boolean; signedName: string | null };

export async function offersForCandidate(candidateId: string): Promise<CandidateOffer[]> {
  const rows = await db.offer.findMany({ where: { state: { in: ["SENT", "ACCEPTED", "DECLINED"] }, application: { candidateId } }, select: { applicationId: true }, take: 10, orderBy: { createdAt: "desc" } });
  const out: CandidateOffer[] = [];
  for (const r of rows) {
    const d = await letterData(r.applicationId); const o = await db.offer.findUnique({ where: { applicationId: r.applicationId }, select: { validUntil: true } });
    if (d) out.push({ applicationId: d.applicationId, jobTitle: d.jobTitle, organisation: d.organisation, state: d.state as CandidateOffer["state"], amountText: d.amountText, startDate: d.startDate, validUntil: d.validUntil, terms: d.terms, expired: Boolean(o?.validUntil && dayEnd(o.validUntil).getTime() < Date.now() && d.state === "SENT"), signedName: d.signedName });
  }
  return out;
}

const norm = (s: string) => s.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();

export async function respondToOffer(candidateId: string, applicationId: string, answer: { decision: "accept" | "decline"; typedName?: string; reason?: string }): Promise<{ ok: true } | { ok: false; error: string }> {
  const app = await db.application.findUnique({ where: { id: applicationId }, select: { candidateId: true, candidate: { select: { name: true } }, offer: { select: { id: true, state: true, validUntil: true } } } });
  if (!app || app.candidateId !== candidateId || !app.offer) return { ok: false, error: "That offer was not found." };
  const offer = app.offer;
  if (offer.state !== "SENT") return { ok: false, error: offer.state === "ACCEPTED" ? "You have already accepted this offer." : offer.state === "DECLINED" ? "You have already declined this offer." : "This offer is not ready for a reply yet." };
  if (offer.validUntil && dayEnd(offer.validUntil).getTime() < Date.now()) return { ok: false, error: "The reply-by date has passed. Please contact the hiring team." };
  if (answer.decision === "accept" && norm(answer.typedName ?? "") !== norm(app.candidate.name)) return { ok: false, error: `Type your full name exactly as it appears here: ${app.candidate.name}.` };
  const to = answer.decision === "accept" ? "ACCEPTED" : "DECLINED";
  const done = await prismaOfferStore.transition(offer.id, "SENT", to, to === "ACCEPTED" ? "accept" : undefined, undefined, null);
  if (!done) return { ok: false, error: "This offer was just changed. Reload the page." };
  await db.offer.update({ where: { id: offer.id }, data: to === "ACCEPTED" ? { signedName: (answer.typedName ?? "").trim().slice(0, 200), signedAt: new Date() } : { declineReason: answer.reason?.trim().slice(0, 500) || null } });
  await emit(null, "offer.signed", "Offer", offer.id, { decision: to, applicationId });
  return { ok: true };
}
