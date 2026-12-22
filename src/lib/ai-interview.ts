// Pure rules for the written AI interview: answer limits, the offline question bank, and quote checking.
export const ANSWER_MIN = 2;
export const ANSWER_MAX = 4000;
export const QUESTIONS_MIN = 3;
export const QUESTIONS_MAX = 10;
export const INTERVIEW_LANGUAGES = [["en", "English"], ["bn", "Bangla"], ["candidate", "The language the candidate writes in"]] as const;
export const INTERVIEW_STYLES = [["friendly", "Friendly: warm and encouraging"], ["standard", "Standard: professional"], ["challenging", "Challenging: asks for more depth"]] as const;

export type InterviewCriterion = { id: string; label: string; must: boolean };
export type Turn = { role: "AI" | "CANDIDATE"; text: string };

export function cleanAnswer(raw: unknown): { ok: true; text: string } | { ok: false; error: string } {
  const text = (typeof raw === "string" ? raw : "").replace(/\r\n/g, "\n").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim();
  if (text.length < ANSWER_MIN) return { ok: false, error: "Write an answer before sending." };
  if (text.length > ANSWER_MAX) return { ok: false, error: `Keep each answer under ${ANSWER_MAX.toLocaleString("en-US")} characters.` };
  return { ok: true, text };
}

export const clampQuestions = (n: unknown): number => {
  const v = Number(n);
  return Number.isInteger(v) ? Math.min(QUESTIONS_MAX, Math.max(QUESTIONS_MIN, v)) : 5;
};

/** Job criteria from the stored JSON, tolerant of anything odd. */
export function interviewCriteria(raw: unknown): InterviewCriterion[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((c): InterviewCriterion[] => {
    const x = c as { id?: unknown; label?: unknown; must?: unknown };
    return typeof x?.id === "string" && typeof x.label === "string" && x.label.trim() ? [{ id: x.id, label: x.label.trim(), must: x.must === true }] : [];
  });
}

/** Used when the AI is unavailable, so a candidate is never stuck: the same plain questions every time. */
export function fallbackQuestion(jobTitle: string, criteria: InterviewCriterion[], asked: number): string {
  if (asked === 0) return `Thanks for your time. Tell us a little about your background and why you are interested in the ${jobTitle.slice(0, 60)} role.`;
  const ordered = [...criteria].sort((a, b) => Number(b.must) - Number(a.must));
  const c = ordered[(asked - 1) % Math.max(ordered.length, 1)];
  return c ? `Describe a specific time you showed this in practice: ${c.label.replace(/[.\s]+$/, "")}. What did you do, and what was the result?` : "Tell us about a piece of work you are proud of and what your part in it was.";
}

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").replace(/[“”]/g, '"').replace(/[‘’]/g, "'").trim();

/** A quote counts only if it really appears in what the candidate wrote. Anything else is dropped, never shown. */
export function verifiedQuote(quote: string | null | undefined, answers: string[]): string | null {
  if (!quote) return null;
  const q = norm(quote.replace(/^["'\s]+|["'\s.…]+$/g, ""));
  if (q.length < 8) return null;
  return answers.some((a) => norm(a).includes(q)) ? quote.trim() : null;
}

export type Assessment = {
  summary: string;
  criteria: { id: string; label: string; must: boolean; evidenced: boolean; quote: string | null }[];
  followUps: string[];
  promptVersion: string;
};

/** Joins the model's answer to the job's criteria and keeps only quotes that are real. */
export function buildAssessment(
  out: { summary: string; criteria: { id: string; evidenced: boolean; quote: string | null }[]; followUps: string[] },
  criteria: InterviewCriterion[], answers: string[], promptVersion: string,
): Assessment {
  const byId = new Map(out.criteria.map((c) => [c.id, c]));
  return {
    summary: out.summary.trim(),
    criteria: criteria.map((c) => {
      const got = byId.get(c.id);
      const quote = got?.evidenced ? verifiedQuote(got.quote, answers) : null;
      return { id: c.id, label: c.label, must: c.must, evidenced: quote !== null, quote };
    }),
    followUps: out.followUps.map((f) => f.trim()).filter(Boolean).slice(0, 4),
    promptVersion,
  };
}
