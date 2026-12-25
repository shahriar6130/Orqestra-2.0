import { getInterviewSettings } from "@/server/interview-settings";
// The written AI interview behind /jobs. A candidate may only ever touch their own application's interview.
// The AI asks one question at a time; when it is unavailable a fixed question bank takes over so nobody is stuck.
// The result is advisory: a summary, evidence quotes that are checked against the candidate's own words, and
// follow-up questions. There is no score and no recommendation, and nothing here moves an application's stage.
import { Prisma } from "@prisma/client";
import { buildAssessment, clampQuestions, cleanAnswer, fallbackQuestion, interviewCriteria, type Assessment, type Turn } from "@/lib/ai-interview";
import { AiUnavailable, runTask } from "@/server/ai/client";
import { INTERVIEW_PROMPT_VERSION } from "@/server/ai/prompts";
import type { InterviewAssessOut, InterviewTurnOut } from "@/server/ai/schemas";
import { db } from "@/server/db";
import { emit } from "@/server/events";

export class InterviewError extends Error {}

export type InterviewView = {
  applicationId: string; jobTitle: string; state: "INVITED" | "IN_PROGRESS" | "COMPLETED";
  total: number; answered: number; turns: Turn[]; needsAdvance: boolean;
};

const load = (candidateId: string, applicationId: string) => db.aiInterview.findFirst({
  where: { applicationId, application: { candidateId } },
  select: {
    id: true, state: true, questionCount: true,
    application: { select: { id: true, job: { select: { title: true, description: true, criteria: true, aiInterviewInstructions: true, aiInterviewLanguage: true, aiInterviewStyle: true } } } },
    turns: { orderBy: { ord: "asc" }, select: { ord: true, role: true, text: true } },
  },
});
type Loaded = NonNullable<Awaited<ReturnType<typeof load>>>;

const asTurns = (i: Loaded): Turn[] => i.turns.map((t) => ({ role: t.role === "AI" ? "AI" : "CANDIDATE", text: t.text }));

/** Created when someone applies through /jobs (and the job has AI interviews on). Safe to call twice. */
export async function inviteToInterview(applicationId: string): Promise<void> {
  const app = await db.application.findUnique({ where: { id: applicationId }, select: { job: { select: { aiInterview: true, aiInterviewQuestions: true } } } });
  if (!app?.job.aiInterview || !(await getInterviewSettings()).enabled) return; // the Super Admin can switch interviews off for everyone
  const existed = Boolean(await db.aiInterview.findUnique({ where: { applicationId }, select: { id: true } }));
  await db.aiInterview.upsert({ where: { applicationId }, create: { applicationId, questionCount: clampQuestions(app.job.aiInterviewQuestions) }, update: {} });
  if (!existed) await (await import("./mail")).sendAiInterviewEmail(applicationId); // once, when the interview is first created
}

export async function getInterview(candidateId: string, applicationId: string): Promise<InterviewView | null> {
  const i = await load(candidateId, applicationId);
  if (!i) return null;
  const turns = asTurns(i);
  const answered = turns.filter((t) => t.role === "CANDIDATE").length;
  const last = turns[turns.length - 1];
  return {
    applicationId, jobTitle: i.application.job.title, state: i.state, total: i.questionCount, answered, turns,
    needsAdvance: i.state === "IN_PROGRESS" && last?.role === "CANDIDATE", // the answer was saved but the next step was not
  };
}

type Guidance = { aiInterviewInstructions: string | null; aiInterviewLanguage: string; aiInterviewStyle: string };
const guidance = (job: Guidance) => ({
  ...(job.aiInterviewInstructions ? { instructions: job.aiInterviewInstructions } : {}),
  language: job.aiInterviewLanguage === "bn" || job.aiInterviewLanguage === "candidate" ? job.aiInterviewLanguage : "en",
  style: job.aiInterviewStyle === "friendly" || job.aiInterviewStyle === "challenging" ? job.aiInterviewStyle : "standard",
} as const);

async function nextQuestion(i: Loaded, turns: Turn[], asked: number): Promise<string> {
  const job = i.application.job;
  const criteria = interviewCriteria(job.criteria);
  try {
    const out = await runTask<InterviewTurnOut>("interview-turn", { jobTitle: job.title, description: job.description.slice(0, 3000), criteria, transcript: turns, asked, total: i.questionCount, ...guidance(job) });
    const q = out.question.trim();
    const seen = new Set(turns.filter((t) => t.role === "AI").map((t) => t.text.trim().toLowerCase()));
    return seen.has(q.toLowerCase()) ? fallbackQuestion(job.title, criteria, asked) : q; // a model that repeats itself gets replaced by the fixed bank
  } catch (error) {
    if (error instanceof AiUnavailable) return fallbackQuestion(job.title, criteria, asked);
    throw error;
  }
}

async function addTurn(interviewId: string, ord: number, role: "AI" | "CANDIDATE", text: string): Promise<boolean> {
  try { await db.aiInterviewTurn.create({ data: { interviewId, ord, role, text } }); return true; }
  catch (error) { if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return false; throw error; } // someone else wrote that turn first
}

async function assess(i: Loaded, turns: Turn[]): Promise<{ assessment: Assessment | null; model: string | null }> {
  const job = i.application.job;
  const criteria = interviewCriteria(job.criteria);
  const answers = turns.filter((t) => t.role === "CANDIDATE").map((t) => t.text);
  try {
    const out = await runTask<InterviewAssessOut>("interview-assess", { jobTitle: job.title, criteria, transcript: turns, ...(job.aiInterviewInstructions ? { instructions: job.aiInterviewInstructions } : {}) });
    return { assessment: buildAssessment(out, criteria, answers, INTERVIEW_PROMPT_VERSION), model: process.env.AI_PROVIDER ?? "mock" };
  } catch (error) {
    if (error instanceof AiUnavailable) return { assessment: null, model: null }; // the transcript is still there for a person to read
    throw error;
  }
}

/** Starts the interview, or picks it up where it was left. */
export async function beginInterview(candidateId: string, applicationId: string): Promise<void> {
  const i = await load(candidateId, applicationId);
  if (!i) throw new InterviewError("This interview is not available.");
  if (i.state === "COMPLETED") return;
  if (i.turns.length > 0) return;
  const question = await nextQuestion(i, [], 0);
  if (await addTurn(i.id, 0, "AI", question)) {
    await db.aiInterview.update({ where: { id: i.id }, data: { state: "IN_PROGRESS", startedAt: new Date() } });
    await emit(null, "ai_interview.started", "Application", applicationId);
  }
}

/** Saves an answer, then moves on. Throws InterviewError with a message fit to show. */
export async function submitAnswer(candidateId: string, applicationId: string, raw: unknown): Promise<void> {
  const clean = cleanAnswer(raw);
  if (!clean.ok) throw new InterviewError(clean.error);
  const i = await load(candidateId, applicationId);
  if (!i || i.state !== "IN_PROGRESS") throw new InterviewError("This interview is not open for answers.");
  const last = i.turns[i.turns.length - 1];
  if (!last || last.role !== "AI") throw new InterviewError("Your last answer was already sent.");
  if (!(await addTurn(i.id, last.ord + 1, "CANDIDATE", clean.text))) throw new InterviewError("Your answer was already sent.");
  await advance(candidateId, applicationId);
}

/** After an answer is saved: ask the next question, or finish and write the assessment. Idempotent. */
export async function advance(candidateId: string, applicationId: string): Promise<void> {
  const i = await load(candidateId, applicationId);
  if (!i || i.state !== "IN_PROGRESS") return;
  const turns = asTurns(i);
  const last = i.turns[i.turns.length - 1];
  if (!last || last.role !== "CANDIDATE") return;
  const answered = turns.filter((t) => t.role === "CANDIDATE").length;
  if (answered >= i.questionCount) {
    const { assessment, model } = await assess(i, turns);
    const done = await db.aiInterview.updateMany({
      where: { id: i.id, state: "IN_PROGRESS" },
      data: { state: "COMPLETED", completedAt: new Date(), assessment: assessment ? (assessment as unknown as Prisma.InputJsonValue) : Prisma.DbNull, model },
    });
    if (done.count === 1) await emit(null, "ai_interview.completed", "Application", applicationId, { assessed: assessment !== null });
    return;
  }
  const question = await nextQuestion(i, turns, answered);
  await addTurn(i.id, last.ord + 1, "AI", question);
}

// ---- for recruiters ----

export type RecruiterInterview = { state: InterviewView["state"]; total: number; answered: number; turns: Turn[]; assessment: Assessment | null; completedAt: string | null };

export async function interviewForRecruiter(applicationId: string): Promise<RecruiterInterview | null> {
  const i = await db.aiInterview.findUnique({
    where: { applicationId },
    select: { state: true, questionCount: true, assessment: true, completedAt: true, turns: { orderBy: { ord: "asc" }, select: { role: true, text: true } } },
  });
  if (!i) return null;
  const turns: Turn[] = i.turns.map((t) => ({ role: t.role === "AI" ? "AI" : "CANDIDATE", text: t.text }));
  return { state: i.state, total: i.questionCount, answered: turns.filter((t) => t.role === "CANDIDATE").length, turns, assessment: (i.assessment as Assessment | null) ?? null, completedAt: i.completedAt?.toISOString() ?? null };
}
