import { describe, expect, it } from "vitest";
import { mockInterviewAssess, mockInterviewTurn } from "./providers/mock";
import { InterviewAssessOut, InterviewTurnOut } from "./schemas";

const criteria = [{ id: "a", label: "Develop AI models", must: true }, { id: "b", label: "Numpy and Pandas", must: false }, { id: "c", label: "3+ years of relevant experience", must: false }];
const base = { jobTitle: "ML Engineer", description: "", criteria, total: 5 };

describe("offline interviewer", () => {
  it("opens with background and stays inside the schema", () => {
    const q = mockInterviewTurn({ ...base, transcript: [], asked: 0 });
    expect(InterviewTurnOut.safeParse(q).success).toBe(true);
    expect(q.question).toMatch(/background/);
  });
  it("never asks the same criterion twice, even when the answers never mention it", () => {
    const transcript: { role: "AI" | "CANDIDATE"; text: string }[] = [];
    const asked: string[] = [];
    for (let i = 0; i < 4; i += 1) {
      const q = mockInterviewTurn({ ...base, transcript, asked: i }).question;
      expect(asked).not.toContain(q);
      asked.push(q);
      transcript.push({ role: "AI", text: q }, { role: "CANDIDATE", text: "I like building things." });
    }
  });
  it("assesses with quotes that really are in the answers, no score", () => {
    const transcript = [{ role: "AI" as const, text: "Q?" }, { role: "CANDIDATE" as const, text: "I develop AI models end to end. I also mentor juniors." }];
    const out = mockInterviewAssess({ jobTitle: "ML", criteria, transcript });
    expect(InterviewAssessOut.safeParse(out).success).toBe(true);
    expect(out.criteria[0]).toMatchObject({ id: "a", evidenced: true });
    expect(transcript[1].text).toContain(out.criteria[0].quote!);
    expect(out.criteria[1].evidenced).toBe(false);
    expect(Object.keys(out)).not.toContain("score");
  });
});
