import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  role: vi.fn(),
  job: { create: vi.fn(), findUnique: vi.fn(), update: vi.fn() },
  emit: vi.fn(),
}));
vi.mock("@/server/guard", () => ({ requireRole: async () => m.role() }));
vi.mock("@/server/db", () => ({ db: { job: m.job } }));
vi.mock("@/server/events", () => ({ emit: m.emit }));

import { createJob, setJobOnWebsite, updateJob } from "./jobs";

const criteria = [{ id: "a", label: "Writes clear reports", must: true, kind: "other" }];
const input = { title: "Analyst", workMode: "onsite", description: "Analyse things and report them clearly.", criteria };

beforeEach(() => {
  vi.resetAllMocks();
  m.role.mockResolvedValue({ id: "hr", role: "ADMIN" });
  m.job.create.mockResolvedValue({ id: "j1" });
});

describe("a new job", () => {
  it("goes on the website straight away", async () => {
    expect(await createJob(input)).toEqual({ ok: true, id: "j1" });
    expect(m.job.create.mock.calls[0][0].data).toMatchObject({ status: "OPEN", title: "Analyst" });
  });
  it("still needs a valid criteria list", async () => {
    const r = await createJob({ ...input, criteria: [] });
    expect(r.ok).toBe(false);
    expect(m.job.create).not.toHaveBeenCalled();
  });
});

describe("AI interview settings on a job", () => {
  it("saves instructions, language and style", async () => {
    await createJob({ ...input, aiInterviewInstructions: "  Focus on written English.  ", aiInterviewLanguage: "candidate", aiInterviewStyle: "friendly" });
    expect(m.job.create.mock.calls[0][0].data).toMatchObject({ aiInterviewInstructions: "Focus on written English.", aiInterviewLanguage: "candidate", aiInterviewStyle: "friendly" });
  });
  it("defaults to English and a standard style, and treats empty instructions as none", async () => {
    await createJob({ ...input, aiInterviewInstructions: "" });
    expect(m.job.create.mock.calls[0][0].data).toMatchObject({ aiInterviewLanguage: "en", aiInterviewStyle: "standard" });
    expect(m.job.create.mock.calls[0][0].data.aiInterviewInstructions).toBeUndefined();
  });
  it("refuses instructions that ask about people instead of the work, unknown options and very long text", async () => {
    expect((await createJob({ ...input, aiInterviewInstructions: "Ask about their religion and age." })).ok).toBe(false);
    expect((await createJob({ ...input, aiInterviewLanguage: "fr" })).ok).toBe(false);
    expect((await createJob({ ...input, aiInterviewInstructions: "x".repeat(1501) })).ok).toBe(false);
    expect(m.job.create).not.toHaveBeenCalled();
  });
});

describe("editing the AI interview settings", () => {
  it("clears the instructions when they are emptied", async () => {
    m.job.findUnique.mockResolvedValue({ id: "j1", status: "OPEN" });
    await updateJob("j1", { ...input, aiInterviewInstructions: "" });
    expect(m.job.update.mock.calls[0][0].data).toMatchObject({ aiInterviewInstructions: null });
  });
});

describe("showing and hiding a job", () => {
  it("hides an open job (back to draft) and shows it again", async () => {
    m.job.findUnique.mockResolvedValue({ status: "OPEN", criteria });
    expect(await setJobOnWebsite("j1", false)).toEqual({ ok: true, id: "j1" });
    expect(m.job.update).toHaveBeenCalledWith({ where: { id: "j1" }, data: { status: "DRAFT" } });
    m.job.findUnique.mockResolvedValue({ status: "DRAFT", criteria });
    await setJobOnWebsite("j1", true);
    expect(m.job.update).toHaveBeenLastCalledWith({ where: { id: "j1" }, data: { status: "OPEN" } });
    expect(m.emit).toHaveBeenLastCalledWith("hr", "job.published", "Job", "j1", undefined);
  });
  it("does nothing when it is already in that state", async () => {
    m.job.findUnique.mockResolvedValue({ status: "OPEN", criteria });
    await setJobOnWebsite("j1", true);
    expect(m.job.update).not.toHaveBeenCalled();
  });
  it("leaves closed and missing jobs alone, and will not show a job with invalid criteria", async () => {
    m.job.findUnique.mockResolvedValue({ status: "CLOSED", criteria });
    expect(await setJobOnWebsite("j1", true)).toMatchObject({ ok: false, error: "This job is closed." });
    m.job.findUnique.mockResolvedValue(null);
    expect(await setJobOnWebsite("j1", false)).toMatchObject({ ok: false });
    m.job.findUnique.mockResolvedValue({ status: "DRAFT", criteria: [] });
    expect((await setJobOnWebsite("j1", true)).ok).toBe(false);
    expect(m.job.update).not.toHaveBeenCalled();
  });
});
