import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  runTask: vi.fn(),
  db: {
    aiInterview: { findFirst: vi.fn(), update: vi.fn() },
    aiInterviewTurn: { create: vi.fn() },
  },
  emit: vi.fn(),
}));
vi.mock("@/server/db", () => ({ db: m.db }));
vi.mock("@/server/events", () => ({ emit: m.emit }));
vi.mock("@/server/ai/client", () => ({ runTask: m.runTask, AiUnavailable: class AiUnavailable extends Error {} }));

import { beginInterview } from "./ai-interview";

const loaded = (job: Record<string, unknown>) => ({
  id: "i1", state: "INVITED", questionCount: 5, turns: [],
  application: { id: "a1", job: { title: "Analyst", description: "Do analysis.", criteria: [{ id: "c1", label: "Writes reports", must: true }], ...job } },
});

beforeEach(() => {
  vi.resetAllMocks();
  m.runTask.mockResolvedValue({ question: "Tell me about your background and why this role?" });
  m.db.aiInterviewTurn.create.mockResolvedValue({});
});

describe("the hiring team's settings reach the AI interviewer", () => {
  it("passes the instructions, language and style with the question request", async () => {
    m.db.aiInterview.findFirst.mockResolvedValue(loaded({ aiInterviewInstructions: "Focus on customer complaints.", aiInterviewLanguage: "bn", aiInterviewStyle: "challenging" }));
    await beginInterview("cand", "a1");
    expect(m.runTask).toHaveBeenCalledWith("interview-turn", expect.objectContaining({ instructions: "Focus on customer complaints.", language: "bn", style: "challenging", total: 5 }));
  });
  it("sends no instructions when there are none, and falls back to English and standard for odd values", async () => {
    m.db.aiInterview.findFirst.mockResolvedValue(loaded({ aiInterviewInstructions: null, aiInterviewLanguage: "xx", aiInterviewStyle: "weird" }));
    await beginInterview("cand", "a1");
    const sent = m.runTask.mock.calls[0][1] as Record<string, unknown>;
    expect(sent).not.toHaveProperty("instructions");
    expect(sent).toMatchObject({ language: "en", style: "standard" });
  });
});
