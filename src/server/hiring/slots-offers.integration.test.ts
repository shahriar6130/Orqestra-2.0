import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@prisma/client";

// Candidate-chosen interview times and offer replies, against a real (disposable, local) PostgreSQL.
const mocks = vi.hoisted(() => ({ me: null as null | { id: string; role: string } }));
vi.mock("server-only", () => ({}));
vi.mock("@/server/guard", () => {
  class Forbidden extends Error {}
  return { Forbidden, requireRole: async () => { if (!mocks.me) throw new Forbidden("signed out"); return mocks.me; } };
});
vi.mock("@/server/mail", () => ({ sendMail: async () => ({ sent: true }) }));
vi.mock("./mail", () => ({ sendInterviewEmail: async () => ({ sent: true }), sendStageEmail: async () => ({ sent: true }) }));

const url = process.env.TEST_DATABASE_URL;
const local = url && ["127.0.0.1", "localhost"].includes(new URL(url).hostname);
const dhaka = (offsetDays: number, hh: number) => { const d = new Date(Date.now() + offsetDays * 86_400_000 + 6 * 3_600_000); return `${d.toISOString().slice(0, 10)}T${String(hh).padStart(2, "0")}:00`; };

describe.skipIf(!local)("slots and offer replies on a disposable database", () => {
  let db: PrismaClient; let S: typeof import("./slots"); let L: typeof import("./offer-letter");
  const tag = Math.random().toString(36).slice(2, 7);
  const ids = { hr: "", iv: "", candA: "", candB: "", job: "", app: "", app2: "" };

  beforeAll(async () => {
    vi.stubEnv("DATABASE_URL", url!);
    if ((await import("@/server/database-config")).databaseUrl() !== url) throw new Error("Refusing to run: set STORAGE_DIR to an empty folder so the app uses TEST_DATABASE_URL.");
    db = (await import("@/server/db")).db as unknown as PrismaClient; S = await import("./slots"); L = await import("./offer-letter");
    const mk = async (name: string, role: "ADMIN" | "EMPLOYEE") => (await db.user.create({ data: { name: `${name} ${tag}`, email: `${crypto.randomUUID()}@test.invalid`, role } })).id;
    ids.hr = await mk("HR", "ADMIN"); ids.iv = await mk("Interviewer", "EMPLOYEE");
    ids.candA = (await db.candidate.create({ data: { name: `Cara Candidate ${tag}`, email: `${crypto.randomUUID()}@test.invalid` } })).id;
    ids.candB = (await db.candidate.create({ data: { name: `Other Person ${tag}`, email: `${crypto.randomUUID()}@test.invalid` } })).id;
    ids.job = (await db.job.create({ data: { title: `Role ${tag}`, description: "x", status: "OPEN", criteria: [] } })).id;
    ids.app = (await db.application.create({ data: { jobId: ids.job, candidateId: ids.candA, stage: "SCREEN" } })).id;
    ids.app2 = (await db.application.create({ data: { jobId: ids.job, candidateId: ids.candB, stage: "SCREEN" } })).id;
    mocks.me = { id: ids.hr, role: "ADMIN" };
  });
  afterAll(async () => {
    const apps = [ids.app, ids.app2];
    await db.interviewSlotRequest.deleteMany({ where: { applicationId: { in: apps } } }); await db.interview.deleteMany({ where: { applicationId: { in: apps } } });
    await db.offer.deleteMany({ where: { applicationId: { in: apps } } }); await db.event.deleteMany({ where: { actorId: ids.hr } });
    await db.application.deleteMany({ where: { id: { in: apps } } }); await db.candidate.deleteMany({ where: { id: { in: [ids.candA, ids.candB] } } });
    await db.job.delete({ where: { id: ids.job } }); await db.user.deleteMany({ where: { id: { in: [ids.hr, ids.iv] } } });
  });

  it("refuses fewer than two times, times in the past, and non-interviewers", async () => {
    const base = { applicationId: ids.app, interviewerIds: [ids.iv], mode: "video" };
    expect((await S.offerSlots({ ...base, slots: [dhaka(3, 10)] })).ok).toBe(false);
    expect((await S.offerSlots({ ...base, slots: [dhaka(-1, 10), dhaka(2, 10)] })).ok).toBe(false);
    expect((await S.offerSlots({ ...base, interviewerIds: ["nobody"], slots: [dhaka(3, 10), dhaka(4, 10)] })).ok).toBe(false);
  });
  it("shows the candidate only their own times, books the one they pick, once", async () => {
    expect((await S.offerSlots({ applicationId: ids.app, interviewerIds: [ids.iv], mode: "video", slots: [dhaka(3, 10), dhaka(4, 10), dhaka(5, 10)] })).ok).toBe(true);
    expect(await S.slotsForCandidate(ids.candB)).toHaveLength(0);
    const mine = await S.slotsForCandidate(ids.candA);
    expect(mine).toHaveLength(1); expect(mine[0]!.slots).toHaveLength(3);
    expect((await S.chooseSlot(ids.candB, mine[0]!.requestId, mine[0]!.slots[0]!)).ok).toBe(false); // someone else's request
    expect((await S.chooseSlot(ids.candA, mine[0]!.requestId, "2030-01-01T00:00:00.000Z")).ok).toBe(false); // not on offer
    const [first, second] = await Promise.all([S.chooseSlot(ids.candA, mine[0]!.requestId, mine[0]!.slots[1]!), S.chooseSlot(ids.candA, mine[0]!.requestId, mine[0]!.slots[2]!)]);
    expect([first.ok, second.ok].filter(Boolean)).toHaveLength(1);
    expect(await db.interview.count({ where: { applicationId: ids.app } })).toBe(1);
    expect((await db.application.findUnique({ where: { id: ids.app } }))!.stage).toBe("INTERVIEW");
    expect(await S.slotsForCandidate(ids.candA)).toHaveLength(0);
  });
  it("hides a time once the interviewer has been booked for it", async () => {
    await S.offerSlots({ applicationId: ids.app2, interviewerIds: [ids.iv], mode: "phone", slots: [dhaka(6, 11), dhaka(7, 11)] });
    await db.interview.create({ data: { applicationId: ids.app, scheduledAt: new Date(new Date(`${dhaka(6, 11)}:00Z`).getTime() - 6 * 3_600_000 + 20 * 60_000), interviewerIds: [ids.iv], mode: "video" } });
    const open = await S.slotsForCandidate(ids.candB);
    expect(open[0]!.slots).toHaveLength(1);
  });

  it("offer: only the owner can answer, a wrong name is refused, the right one hires, and it cannot be answered twice", async () => {
    await db.application.update({ where: { id: ids.app }, data: { stage: "OFFER" } });
    const offer = await db.offer.create({ data: { applicationId: ids.app, amount: "85000", state: "SENT", sentAt: new Date(), createdById: ids.hr } });
    expect((await L.respondToOffer(ids.candB, ids.app, { decision: "accept", typedName: `Cara Candidate ${tag}` })).ok).toBe(false);
    expect((await L.respondToOffer(ids.candA, ids.app, { decision: "accept", typedName: "Someone Else" })).ok).toBe(false);
    expect((await L.respondToOffer(ids.candA, ids.app, { decision: "accept", typedName: `  cara   CANDIDATE ${tag} ` })).ok).toBe(true);
    const o = await db.offer.findUnique({ where: { id: offer.id } });
    expect(o!.state).toBe("ACCEPTED"); expect(o!.signedName).toContain("cara"); expect(o!.signedAt).not.toBeNull();
    expect((await db.application.findUnique({ where: { id: ids.app } }))!.stage).toBe("HIRED");
    expect((await L.respondToOffer(ids.candA, ids.app, { decision: "decline" })).ok).toBe(false);
    const pdf = await L.offerLetterPdf((await L.letterData(ids.app))!);
    expect(Buffer.from(pdf.slice(0, 5)).toString()).toBe("%PDF-");
  });
  it("offer: refuses a reply after the reply-by date, and records a decline with a reason", async () => {
    await db.application.update({ where: { id: ids.app2 }, data: { stage: "OFFER" } });
    const o2 = await db.offer.create({ data: { applicationId: ids.app2, amount: "50000", state: "SENT", sentAt: new Date(), createdById: ids.hr, validUntil: new Date(Date.now() - 3 * 86_400_000) } });
    expect((await L.respondToOffer(ids.candB, ids.app2, { decision: "decline" })).ok).toBe(false);
    await db.offer.update({ where: { id: o2.id }, data: { validUntil: null } });
    expect((await L.respondToOffer(ids.candB, ids.app2, { decision: "decline", reason: "Took another job" })).ok).toBe(true);
    expect((await db.offer.findUnique({ where: { id: o2.id } }))!.declineReason).toBe("Took another job");
    expect((await db.application.findUnique({ where: { id: ids.app2 } }))!.stage).toBe("OFFER");
  });
});
