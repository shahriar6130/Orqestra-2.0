import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@prisma/client";

// The written AI interview against a real (disposable, local) PostgreSQL: who may touch it, that every step is safe to
// repeat or race, that a half-finished step can be picked up, and what is stored at the end.
const mocks = vi.hoisted(() => ({ sendMail: vi.fn(), override: null as null | ((task: string, input: unknown) => Promise<unknown>) }));
vi.mock("server-only", () => ({}));
vi.mock("@/server/mail", () => ({ sendMail: mocks.sendMail }));
vi.mock("@/server/ai/client", async (original) => {
  const actual = await original<typeof import("@/server/ai/client")>();
  return { ...actual, runTask: (task: string, input: unknown) => (mocks.override ? mocks.override(task, input) : (actual.runTask as (t: string, i: unknown) => Promise<unknown>)(task, input)) };
});

const url = process.env.TEST_DATABASE_URL;
const local = url && ["127.0.0.1", "localhost"].includes(new URL(url).hostname);

describe.skipIf(!local)("AI interview on a disposable database", () => {
  let db: PrismaClient;
  let mod: typeof import("./ai-interview");
  const ids = { job: "", plainJob: "", me: "", other: "", app: "", otherApp: "" };
  const email = () => `${crypto.randomUUID()}@test.invalid`;
  /** A fresh candidate applying to the interview job (one application per candidate and job). */
  const freshApplication = async () => {
    const c = await db.candidate.create({ data: { name: "Fresh Candidate", email: email() } });
    return { candidateId: c.id, applicationId: (await db.application.create({ data: { jobId: ids.job, candidateId: c.id } })).id };
  };

  beforeAll(async () => {
    vi.stubEnv("DATABASE_URL", url!);
    vi.stubEnv("APP_URL", "http://localhost:3199");
    db = (await import("@/server/db")).db as unknown as PrismaClient;
    mod = await import("./ai-interview");
    const job = await db.job.create({ data: { title: "Test designer", description: "Design things", aiInterview: true, aiInterviewQuestions: 3, criteria: [{ id: "c1", label: "Research with users", must: true }, { id: "c2", label: "Prototyping" }] } });
    const plain = await db.job.create({ data: { title: "No interview job", description: "Test", criteria: [], aiInterview: false } });
    const me = await db.candidate.create({ data: { name: "Test Candidate", email: email() } });
    const other = await db.candidate.create({ data: { name: "Another Candidate", email: email() } });
    const app = await db.application.create({ data: { jobId: job.id, candidateId: me.id } });
    const otherApp = await db.application.create({ data: { jobId: job.id, candidateId: other.id } });
    Object.assign(ids, { job: job.id, plainJob: plain.id, me: me.id, other: other.id, app: app.id, otherApp: otherApp.id });
    mocks.sendMail.mockResolvedValue({ sent: true });
  });
  afterAll(async () => { mocks.override = null; vi.unstubAllEnvs(); await db?.$disconnect(); });

  const turns = (applicationId = ids.app) => db.aiInterviewTurn.findMany({ where: { interview: { applicationId } }, orderBy: { ord: "asc" } });

  it("invites once: one interview and one email, however many times it is asked", async () => {
    const before = mocks.sendMail.mock.calls.length;
    await Promise.all(Array.from({ length: 8 }, () => mod.inviteToInterview(ids.app)));
    await mod.inviteToInterview(ids.app);
    expect(await db.aiInterview.count({ where: { applicationId: ids.app } })).toBe(1);
    expect((await db.aiInterview.findUniqueOrThrow({ where: { applicationId: ids.app } })).questionCount).toBe(3);
    expect(mocks.sendMail.mock.calls.length - before).toBe(1);
    await mod.inviteToInterview(ids.otherApp);
    expect(mocks.sendMail.mock.calls.filter((c) => String(c[2]).includes("/interview/")).length).toBeGreaterThanOrEqual(1);
  });

  it("does not invite for a job that has AI interviews off", async () => {
    const app = await db.application.create({ data: { jobId: ids.plainJob, candidateId: ids.me } });
    await mod.inviteToInterview(app.id);
    expect(await db.aiInterview.count({ where: { applicationId: app.id } })).toBe(0);
  });

  it("keeps the interview private to its own candidate", async () => {
    expect(await mod.getInterview(ids.other, ids.app)).toBeNull();
    await expect(mod.beginInterview(ids.other, ids.app)).rejects.toThrow(/not available/);
    await expect(mod.submitAnswer(ids.other, ids.app, "I am someone else")).rejects.toThrow();
    expect(await turns()).toHaveLength(0);
    expect((await mod.getInterview(ids.me, ids.app))?.state).toBe("INVITED");
  });

  it("refuses an answer before the interview has started", async () => {
    await expect(mod.submitAnswer(ids.me, ids.app, "Too early")).rejects.toThrow(/not open/);
  });

  it("starts with one question, even if started twice at once", async () => {
    await Promise.all([mod.beginInterview(ids.me, ids.app), mod.beginInterview(ids.me, ids.app)]);
    await mod.beginInterview(ids.me, ids.app);
    const t = await turns();
    expect(t).toHaveLength(1);
    expect(t[0]).toMatchObject({ ord: 0, role: "AI" });
    const v = (await mod.getInterview(ids.me, ids.app))!;
    expect(v).toMatchObject({ state: "IN_PROGRESS", total: 3, answered: 0, needsAdvance: false, jobTitle: "Test designer" });
    expect(await db.event.count({ where: { subjectId: ids.app, verb: "ai_interview.started" } })).toBe(1);
  });

  it("rejects empty and over-long answers without saving anything", async () => {
    await expect(mod.submitAnswer(ids.me, ids.app, "   ")).rejects.toThrow(/Write an answer/);
    await expect(mod.submitAnswer(ids.me, ids.app, "x".repeat(4001))).rejects.toThrow(/under 4,000/);
    await expect(mod.submitAnswer(ids.me, ids.app, 42)).rejects.toThrow();
    expect(await turns()).toHaveLength(1);
  });

  it("saves a double-clicked answer once and asks exactly one next question", async () => {
    const answer = "I interviewed twelve customers and changed the checkout after what they told me.";
    const results = await Promise.allSettled([mod.submitAnswer(ids.me, ids.app, answer), mod.submitAnswer(ids.me, ids.app, answer)]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const t = await turns();
    expect(t.map((x) => x.role)).toEqual(["AI", "CANDIDATE", "AI"]);
    expect(t.map((x) => x.ord)).toEqual([0, 1, 2]);
    expect(new Set(t.filter((x) => x.role === "AI").map((x) => x.text.toLowerCase())).size).toBe(2);
  });

  it("will not take a second answer to the same question", async () => {
    await db.aiInterviewTurn.create({ data: { interviewId: (await db.aiInterview.findUniqueOrThrow({ where: { applicationId: ids.app } })).id, ord: 3, role: "CANDIDATE", text: "A second answer" } });
    await expect(mod.submitAnswer(ids.me, ids.app, "Another one")).rejects.toThrow(/already sent/);
  });

  it("picks up where it was left when an answer was saved but the next question was not", async () => {
    const v = (await mod.getInterview(ids.me, ids.app))!;
    expect(v.needsAdvance).toBe(true);
    expect(v.answered).toBe(2);
    await Promise.all([mod.advance(ids.me, ids.app), mod.advance(ids.me, ids.app)]);
    await mod.advance(ids.me, ids.app);
    const t = await turns();
    expect(t.map((x) => x.role)).toEqual(["AI", "CANDIDATE", "AI", "CANDIDATE", "AI"]);
    expect((await mod.getInterview(ids.me, ids.app))!.needsAdvance).toBe(false);
  });

  it("finishes after the last answer: completed once, with a transcript and a reading aid", async () => {
    await mod.submitAnswer(ids.me, ids.app, "I built prototypes in Figma and tested them with five users in a week.");
    const done = await db.aiInterview.findUniqueOrThrow({ where: { applicationId: ids.app } });
    expect(done.state).toBe("COMPLETED");
    expect(done.completedAt).not.toBeNull();
    expect(await turns()).toHaveLength(6);
    expect(await db.event.count({ where: { subjectId: ids.app, verb: "ai_interview.completed" } })).toBe(1);
    await mod.advance(ids.me, ids.app); // repeating it changes nothing
    await mod.beginInterview(ids.me, ids.app);
    expect(await turns()).toHaveLength(6);
    expect(await db.event.count({ where: { subjectId: ids.app, verb: "ai_interview.completed" } })).toBe(1);
    await expect(mod.submitAnswer(ids.me, ids.app, "Too late")).rejects.toThrow(/not open/);
    const view = (await mod.getInterview(ids.me, ids.app))!;
    expect(view).toMatchObject({ state: "COMPLETED", answered: 3, total: 3 });
  });

  it("shows the recruiter the transcript and a reading aid, and nothing that looks like a score", async () => {
    const r = (await mod.interviewForRecruiter(ids.app))!;
    expect(r).toMatchObject({ state: "COMPLETED", total: 3, answered: 3 });
    expect(r.turns).toHaveLength(6);
    expect(r.completedAt).toEqual(expect.any(String));
    if (r.assessment) {
      expect(Object.keys(r.assessment).sort()).toEqual(["criteria", "followUps", "promptVersion", "summary"]);
      expect(r.assessment.criteria.map((c) => c.id)).toEqual(["c1", "c2"]);
      const words = r.turns.filter((t) => t.role === "CANDIDATE").map((t) => t.text.toLowerCase()).join(" ");
      for (const c of r.assessment.criteria) if (c.quote) expect(words).toContain(c.quote.toLowerCase().replace(/[.…]+$/, ""));
    }
    expect(JSON.stringify(r)).not.toMatch(/"(score|rating|recommendation)"/i);
    expect(await mod.interviewForRecruiter(ids.plainJob)).toBeNull();
  });

  it("never moves the application's stage", async () => {
    expect((await db.application.findUniqueOrThrow({ where: { id: ids.app } })).stage).toBe("APPLIED");
  });

  it("uses the fixed question bank when the AI is unavailable, and still finishes without a reading aid", async () => {
    const { AiUnavailable } = await import("@/server/ai/client");
    mocks.override = async () => { throw new AiUnavailable(); };
    await mod.inviteToInterview(ids.otherApp);
    await mod.beginInterview(ids.other, ids.otherApp);
    expect((await turns(ids.otherApp))[0].text).toMatch(/Tell us a little about your background/);
    for (const a of ["First answer is here.", "Second answer is here.", "Third answer is here."]) await mod.submitAnswer(ids.other, ids.otherApp, a);
    const done = await db.aiInterview.findUniqueOrThrow({ where: { applicationId: ids.otherApp } });
    expect(done.state).toBe("COMPLETED");
    expect(done.assessment).toBeNull();
    expect(done.model).toBeNull();
    expect((await turns(ids.otherApp)).filter((t) => t.role === "AI").map((t) => t.text).some((q) => /specific time you showed this/.test(q))).toBe(true);
    mocks.override = null;
  });

  it("drops a quote the candidate never wrote, and replaces a question the model repeated", async () => {
    const { candidateId: me, applicationId } = await freshApplication();
    const app = { id: applicationId };
    await mod.inviteToInterview(app.id);
    let asked = 0;
    mocks.override = async (task) => {
      if (task === "interview-turn") { asked++; return { question: "Tell me about your work." }; } // the same question every time
      return { summary: "A short summary.", criteria: [{ id: "c1", evidenced: true, quote: "I invented this sentence entirely" }, { id: "c2", evidenced: true, quote: "tested them with five users" }], followUps: ["One", "Two", "Three", "Four", "Five"] };
    };
    await mod.beginInterview(me, app.id);
    await mod.submitAnswer(me, app.id, "I built prototypes and tested them with five users.");
    const qs = (await turns(app.id)).filter((t) => t.role === "AI").map((t) => t.text);
    expect(qs).toHaveLength(2);
    expect(qs[1]).not.toBe(qs[0]);
    await mod.submitAnswer(me, app.id, "Second answer is here.");
    await mod.submitAnswer(me, app.id, "Third answer is here.");
    const a = (await mod.interviewForRecruiter(app.id))!.assessment!;
    expect(a.criteria.find((c) => c.id === "c1")).toMatchObject({ evidenced: false, quote: null });
    expect(a.criteria.find((c) => c.id === "c2")).toMatchObject({ evidenced: true });
    expect(a.followUps).toHaveLength(4);
    expect(asked).toBeGreaterThan(0);
    mocks.override = null;
  });

  it("leaves the answer saved and recoverable when the model fails with an unexpected error", async () => {
    const { candidateId: me, applicationId } = await freshApplication();
    const app = { id: applicationId };
    await mod.inviteToInterview(app.id);
    await mod.beginInterview(me, app.id);
    mocks.override = async () => { throw new Error("model exploded"); };
    await expect(mod.submitAnswer(me, app.id, "My answer should not be lost.")).rejects.toThrow(/exploded/);
    mocks.override = null;
    const v = (await mod.getInterview(me, app.id))!;
    expect(v.answered).toBe(1);
    expect(v.needsAdvance).toBe(true);
    await mod.advance(me, app.id);
    expect((await mod.getInterview(me, app.id))!).toMatchObject({ needsAdvance: false, answered: 1 });
    expect((await turns(app.id)).map((t) => t.role)).toEqual(["AI", "CANDIDATE", "AI"]);
  });
});
