import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { HANDOVER_SPEC } from "@/server/ai/providers/fixtures";
import { db } from "@/server/db";
import { copyBuiltinAgent, createDraftVersion, publishVersion, readVersionDetails, rejectVersion, setAgentPaused, submitVersionForReview } from "./versions";
import { runAgentVersion } from "./executor";
import { seedAgents } from "../../../prisma/seed/agents";

const { requireRole } = vi.hoisted(() => ({ requireRole: vi.fn() }));
vi.mock("@/server/guard", () => ({ requireRole }));

const url = process.env.AGENT_TEST_DATABASE_URL;
const draft = {
  spec: HANDOVER_SPEC,
  request: "Warn me about handovers nobody accepted.",
  assumptions: ["Use the organisation’s working days."],
  unsupported: [],
  promptVersion: "compile-agent-v1",
};

describe.skipIf(!url)("agent versions with a test database", () => {
  beforeAll(() => {
    vi.stubEnv("DATABASE_URL", url!);
    vi.stubEnv("DEMO_ENABLED", "0");
  });

  afterAll(async () => {
    await db.$disconnect();
    vi.unstubAllEnvs();
  });

  it("only accepts authorized, catalog-valid drafts and stores version metadata", async () => {
    requireRole.mockRejectedValueOnce(new Error("role"));
    await expect(createDraftVersion(draft)).rejects.toThrow("role");
    requireRole.mockResolvedValue({ id: "test-author", role: "SUPER_ADMIN", locale: "en" });
    await expect(createDraftVersion({ ...draft, spec: { ...HANDOVER_SPEC, conditions: [
      { field: "candidate.email", op: "eq", value: "hidden" },
    ] } })).rejects.toThrow("is not a field");

    const first = await createDraftVersion(draft);
    expect(first.number).toBe(1);
    expect(first.request).toBe(draft.request);
    expect(requireRole).toHaveBeenCalledWith("SUPER_ADMIN", "ADMIN");
    expect(readVersionDetails(first.assumptions, "fallback")).toMatchObject({
      authorId: "test-author", promptVersion: draft.promptVersion, assumptions: draft.assumptions,
    });
    await db.agentVersion.update({ where: { id: first.id }, data: { publishedAt: new Date(), reviewerId: "fixture-reviewer" } });
    const second = await createDraftVersion({ ...draft, request: "Update my handover check." }, first.agentId);
    expect(second.number).toBe(2);
    expect(await db.agentVersion.findUniqueOrThrow({ where: { id: first.id } })).toMatchObject({
      request: draft.request, reviewerId: "fixture-reviewer",
    });
  });

  it("requires a different reviewer and a recent successful dry run of the exact draft", async () => {
    const [author, reviewer] = await Promise.all([
      db.user.create({ data: { email: `version-author-${crypto.randomUUID()}@test.invalid`, role: "SUPER_ADMIN", name: "Version author" } }),
      db.user.create({ data: { email: `version-reviewer-${crypto.randomUUID()}@test.invalid`, role: "SUPER_ADMIN", name: "Version reviewer" } }),
    ]);
    const asAuthor = () => requireRole.mockResolvedValue({ id: author.id, role: "SUPER_ADMIN", locale: "en" });
    const asReviewer = () => requireRole.mockResolvedValue({ id: reviewer.id, role: "SUPER_ADMIN", locale: "en" });
    asAuthor();
    const first = await createDraftVersion(draft);
    const version = await createDraftVersion(draft, first.agentId);
    const addRun = (versionId: string, status: "FAILED" | "SUCCEEDED", finishedAt: Date) => db.agentRun.create({
      data: { agentId: first.agentId, versionId, trigger: "dry_run", dryRun: true, status, finishedAt },
    });
    const stale = new Date(Date.now() - 25 * 3_600_000);
    await addRun(first.id, "SUCCEEDED", new Date());
    await addRun(version.id, "SUCCEEDED", stale);
    await addRun(version.id, "FAILED", new Date());
    await expect(submitVersionForReview(version.id)).rejects.toThrow("last 24 hours");
    const dry = await addRun(version.id, "SUCCEEDED", new Date());
    await submitVersionForReview(version.id);
    await expect(publishVersion(version.id)).rejects.toThrow("different admin");
    asReviewer();
    await db.agentRun.update({ where: { id: dry.id }, data: { finishedAt: stale } });
    await expect(publishVersion(version.id)).rejects.toThrow("last 24 hours");
    await db.agentRun.update({ where: { id: dry.id }, data: { finishedAt: new Date() } });
    const published = await publishVersion(version.id);
    expect(published.publishedAt).toBeInstanceOf(Date);
    expect(published.reviewerId).toBe(reviewer.id);
    expect(await db.event.count({ where: { verb: "agent.published", subjectId: version.id } })).toBe(1);
    await expect(publishVersion(version.id)).rejects.toThrow("no longer available");

    asAuthor();
    const revised = await createDraftVersion(draft, first.agentId);
    await addRun(revised.id, "SUCCEEDED", new Date());
    await submitVersionForReview(revised.id);
    asReviewer();
    await expect(rejectVersion(revised.id, " ")).rejects.toThrow("review note");
    const rejected = await rejectVersion(revised.id, "Clarify the working-day condition.");
    expect(readVersionDetails(rejected.assumptions, author.id)).toMatchObject({
      reviewState: "rejected", reviewNote: "Clarify the working-day condition.",
    });
    expect((await db.agentDefinition.findUniqueOrThrow({ where: { id: first.agentId } })).status).toBe("PUBLISHED");
    await expect(publishVersion(revised.id)).rejects.toThrow("waiting for the author");
  });

  it("keeps proposals while pausing execution and resumes the published version", async () => {
    requireRole.mockResolvedValue({ id: "test-author", role: "SUPER_ADMIN", locale: "en" });
    const version = await createDraftVersion(draft);
    await expect(setAgentPaused(version.agentId, false)).rejects.toThrow("published agent");
    await db.agentVersion.update({ where: { id: version.id }, data: { publishedAt: new Date() } });
    await db.agentDefinition.update({ where: { id: version.agentId }, data: { status: "PUBLISHED" } });
    const proposal = await db.agentProposal.create({
      data: {
        agentId: version.agentId, versionId: version.id, runId: "test-run", dedupeKey: "test-subject",
        kind: "finding", title: "Existing proposal", body: "Preserve this in the Inbox.",
        subjectType: "exit_task", subjectId: "test-task",
      },
    });
    await expect(setAgentPaused(version.agentId, true)).resolves.toBe("PAUSED");
    await expect(runAgentVersion(version.id, { trigger: "manual" })).rejects.toThrow("published");
    expect(await db.agentProposal.findUnique({ where: { id: proposal.id } })).toMatchObject({ state: "OPEN" });
    await expect(setAgentPaused(version.agentId, false)).resolves.toBe("PUBLISHED");
    expect((await runAgentVersion(version.id, { trigger: "manual" })).status).toBe("SUCCEEDED");
  });

  it("seeds both built-ins exactly once, protects them from edits, and supports copying", async () => {
    requireRole.mockResolvedValue({ id: "test-author", role: "SUPER_ADMIN", locale: "en" });
    await seedAgents(db);
    await seedAgents(db);
    const rows = await db.agentDefinition.findMany({
      where: { id: { in: ["builtin-late-arrival", "builtin-pending-leave"] } },
      include: { versions: true }, orderBy: { id: "asc" },
    });
    expect(rows.map(({ versions }) => versions.length)).toEqual([1, 1]);
    for (const row of rows) {
      expect(row.builtin).toBe(true);
      expect(row.versions[0].reviewerId).toBe("system");
      await expect(createDraftVersion(draft, row.id)).rejects.toThrow("Copy this built-in");
    }
    const builtin = rows[0];
    await setAgentPaused(builtin.id, true);
    await seedAgents(db);
    expect((await db.agentDefinition.findUniqueOrThrow({ where: { id: builtin.id } })).status).toBe("PAUSED");
    const clone = await copyBuiltinAgent(builtin.id);
    expect(clone.agentId).not.toBe(builtin.id);
    expect(clone.publishedAt).toBeNull();
    expect(await db.agentDefinition.findUniqueOrThrow({ where: { id: clone.agentId } })).toMatchObject({ builtin: false, status: "DRAFT" });
    await setAgentPaused(builtin.id, false);
  });
});
