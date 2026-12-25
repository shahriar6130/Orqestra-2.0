// Candidate emails (M16, FR-M16-01, -05). Owner: Person C.
// One email on every stage change that is not a rejection, each with a fresh 7-day portal link. A rejection gets a
// courteous fixed template with the recruiter's short reason. Never throws: a mail failure never blocks hiring work.
import { db } from "@/server/db";
import { sendMail, type MailResult } from "@/server/mail";
import { createPortalLink, plainStage } from "./portal";
import type { Stage } from "./stages";
import { formatDhaka } from "./format";
import { publicPortalBase } from "@/server/public-portal-url";

export type MailContext = { candidateName: string; jobTitle: string; organisation: string; link: string };

const LINES: Partial<Record<Stage, string>> = {
  APPLIED: "Thank you for applying. We have received your application.",
  SCREEN: "A recruiter is now reviewing your application.",
  INTERVIEW: "We would like to invite you to an interview. We will send you the time separately.",
  OFFER: "We are preparing an offer for you and will be in touch soon.",
  HIRED: "Welcome aboard. HR will contact you about your first day.",
};

/** Null for REJECTED: rejections use rejectionEmail. */
export function stageEmail(stage: Stage, c: MailContext): { subject: string; text: string } | null {
  const line = LINES[stage];
  if (!line) return null;
  return {
    subject: `${c.jobTitle} at ${c.organisation}: ${plainStage(stage)}`,
    text: [
      `Dear ${c.candidateName},`,
      "",
      line,
      "",
      `You can see where your application stands, withdraw it, or ask for a copy of your data here (the link works for 7 days):`,
      c.link,
      "",
      `Kind regards,`,
      `The hiring team at ${c.organisation}`,
    ].join("\n"),
  };
}

/** The note that says the AI interview is ready, with the link to sign in and start it. */
export function aiInterviewEmail(c: { candidateName: string; jobTitle: string; organisation: string; link: string; questions: number }): { subject: string; text: string } {
  return {
    subject: `Your interview for ${c.jobTitle} at ${c.organisation} is ready`,
    text: [
      `Dear ${c.candidateName},`,
      "",
      `Thank you for applying for ${c.jobTitle}. The next step is a short interview with our AI interviewer: ${c.questions} questions, one at a time, answered by voice or in writing. Start whenever suits you, there is no deadline to book.`,
      "",
      "The AI only asks the questions. It does not score you or decide anything. A person on our team reads your answers.",
      "",
      "Sign in and start here:",
      c.link,
      "",
      "Kind regards,",
      `The hiring team at ${c.organisation}`,
    ].join("\n"),
  };
}

/** Emails the candidate that their AI interview is ready. Never throws: a mail failure must not block an application. */
export async function sendAiInterviewEmail(applicationId: string): Promise<MailResult> {
  try {
    const a = await db.application.findUnique({
      where: { id: applicationId },
      select: { job: { select: { title: true } }, candidate: { select: { name: true, email: true } }, aiInterview: { select: { questionCount: true } } },
    });
    if (!a?.aiInterview) return { sent: false, reason: "No interview." };
    const org = await db.organisation.findFirst({ select: { name: true } });
    const mail = aiInterviewEmail({ candidateName: a.candidate.name, jobTitle: a.job.title, organisation: org?.name ?? "Orqestra", questions: a.aiInterview.questionCount, link: `${await publicPortalBase()}/interview/${applicationId}` });
    return await sendMail(a.candidate.email, mail.subject, mail.text);
  } catch {
    return { sent: false, reason: "The email could not be prepared." };
  }
}

export const MAX_EMAIL_REASON = 300;

export function rejectionEmail(c: MailContext, reason: string): { subject: string; text: string } {
  const r = reason.trim().slice(0, MAX_EMAIL_REASON);
  return {
    subject: `Your application for ${c.jobTitle} at ${c.organisation}`,
    text: [
      `Dear ${c.candidateName},`,
      "",
      `Thank you for your interest in the ${c.jobTitle} role and for the time you gave us.`,
      `After careful thought, we have decided not to move forward with your application.`,
      ...(r ? ["", `In short: ${r}`] : []),
      "",
      `We will keep your details only as our notice says, and you can withdraw them or ask for a copy at any time here (the link works for 7 days):`,
      c.link,
      "",
      `We wish you every success, and you are welcome to apply for other roles with us.`,
      "",
      `Kind regards,`,
      `The hiring team at ${c.organisation}`,
    ].join("\n"),
  };
}

/** Sends the email for an application's new stage. Withdrawals by the candidate are not emailed. */
export async function sendStageEmail(applicationId: string, stage: Stage, reason?: string | null): Promise<MailResult> {
  try {
    const a = await db.application.findUnique({
      where: { id: applicationId },
      select: { rejectionReason: true, job: { select: { title: true } }, candidate: { select: { name: true, email: true } } },
    });
    if (!a) return { sent: false, reason: "No application." };
    const org = await db.organisation.findFirst({ select: { name: true } });
    const ctx: MailContext = { candidateName: a.candidate.name, jobTitle: a.job.title, organisation: org?.name ?? "Orqestra", link: await createPortalLink(applicationId) };
    const mail = stage === "REJECTED" ? rejectionEmail(ctx, reason ?? "") : stageEmail(stage, ctx);
    if (!mail) return { sent: false, reason: "No email for this stage." };
    return await sendMail(a.candidate.email, mail.subject, mail.text);
  } catch {
    return { sent: false, reason: "The email could not be prepared." };
  }
}

/** Claim an attempt before sending; stale claims can be retried after five minutes. */
export async function sendInterviewEmail(interviewId: string): Promise<MailResult> {
  const now = new Date();
  const claimed = await db.interview.updateMany({
    where: { id: interviewId, OR: [{ mailStatus: { in: ["PENDING", "FAILED"] } }, { mailStatus: "SENDING", mailAttemptAt: { lt: new Date(now.getTime() - 5 * 60_000) } }] },
    data: { mailStatus: "SENDING", mailAttemptAt: now },
  });
  if (!claimed.count) return { sent: false, reason: "Message was already sent or an attempt is in progress." };
  let result: MailResult = { sent: false, reason: "The email could not be prepared." };
  try {
    const iv = await db.interview.findUnique({ where: { id: interviewId }, select: {
      applicationId: true, scheduledAt: true, mode: true, meetingDetails: true,
      application: { select: { stage: true, candidate: { select: { name: true, email: true } }, job: { select: { title: true } } } },
    } });
    if (iv && iv.application.stage !== "REJECTED" && iv.application.stage !== "HIRED" && iv.scheduledAt > now) {
      const org = await db.organisation.findFirst({ select: { name: true } });
      const link = await createPortalLink(iv.applicationId);
      const mode = ({ video: "Video call", onsite: "On site", phone: "Phone" } as Record<string, string>)[iv.mode] ?? iv.mode;
      const text = [`Dear ${iv.application.candidate.name},`, "", `Your interview for ${iv.application.job.title} is scheduled for ${formatDhaka(iv.scheduledAt, true)} (Dhaka time).`, `Format: ${mode}.`, ...(iv.meetingDetails ? [`Meeting details: ${iv.meetingDetails}`] : ["The hiring team will share the meeting details separately."]), "", `Your application: ${link}`, "", `The hiring team at ${org?.name ?? "Orqestra"}`].join("\n");
      result = await sendMail(iv.application.candidate.email, `Interview for ${iv.application.job.title}`, text);
    } else result = { sent: false, reason: "The interview is no longer eligible for an invitation." };
  } catch { /* The state is recorded below without exposing candidate data. */ }
  await db.interview.updateMany({ where: { id: interviewId, mailStatus: "SENDING", mailAttemptAt: now }, data: { mailStatus: result.sent ? "SENT" : "FAILED" } });
  return result;
}
