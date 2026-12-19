import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ user: vi.fn(), create: vi.fn(), updateMany: vi.fn(), findMany: vi.fn(), createMany: vi.fn(), emit: vi.fn(), count: vi.fn() }));
vi.mock("@/server/guard", () => ({ requireRole: async (...roles: string[]) => { const u = await m.user(); if (roles.length && !roles.includes(u.role)) throw new Error("Forbidden"); return u; } }));
vi.mock("@/server/db", () => ({ db: { announcement: { create: m.create, updateMany: m.updateMany, findMany: m.findMany, count: m.count }, announcementRead: { createMany: m.createMany } } }));
vi.mock("@/server/events", () => ({ emit: m.emit }));

import { AnnouncementError, createAnnouncement, decideAnnouncement, listAnnouncements, markAnnouncementsRead, unreadAnnouncementCount } from "./announcements";

const good = { title: "Office closed Friday", body: "The office is closed this Friday for maintenance." };
beforeEach(() => { vi.resetAllMocks(); m.create.mockResolvedValue({ id: "a1" }); });

describe("announcements (issues #40, #50)", () => {
  it("publishes straight away for Super Admin and HR Admin", async () => {
    for (const role of ["SUPER_ADMIN", "ADMIN"]) {
      m.user.mockResolvedValue({ id: "u1", role, locale: "en" });
      expect(await createAnnouncement(good)).toEqual({ id: "a1", state: "PUBLISHED" });
      expect(m.create.mock.calls.at(-1)![0].data).toMatchObject({ state: "PUBLISHED", authorId: "u1", decidedById: "u1", publishedAt: expect.any(Date) });
    }
    expect(m.emit).toHaveBeenCalledWith("u1", "announcement.published", "Announcement", "a1");
  });

  it("holds an employee's announcement for approval", async () => {
    m.user.mockResolvedValue({ id: "e1", role: "EMPLOYEE", locale: "en" });
    expect(await createAnnouncement(good)).toEqual({ id: "a1", state: "PENDING" });
    expect(m.create.mock.calls[0][0].data).toMatchObject({ state: "PENDING", publishedAt: null });
    expect(m.create.mock.calls[0][0].data).not.toHaveProperty("decidedById");
    expect(m.emit).toHaveBeenCalledWith("e1", "announcement.submitted", "Announcement", "a1");
  });

  it("rejects empty or oversized text before writing", async () => {
    m.user.mockResolvedValue({ id: "u1", role: "ADMIN", locale: "en" });
    await expect(createAnnouncement({ title: "x", body: "long enough body" })).rejects.toThrow(AnnouncementError);
    await expect(createAnnouncement({ title: "Fine title", body: "x".repeat(4001) })).rejects.toThrow(/under 4000/);
    expect(m.create).not.toHaveBeenCalled();
  });

  it("lets only admins decide, only once, and asks for a reason when declining", async () => {
    m.user.mockResolvedValue({ id: "e1", role: "EMPLOYEE", locale: "en" });
    await expect(decideAnnouncement("a1", "PUBLISHED")).rejects.toThrow("Forbidden");
    m.user.mockResolvedValue({ id: "adm", role: "ADMIN", locale: "en" });
    await expect(decideAnnouncement("a1", "REJECTED", "  ")).rejects.toThrow(/why/);
    m.updateMany.mockResolvedValueOnce({ count: 1 });
    await decideAnnouncement("a1", "PUBLISHED");
    expect(m.updateMany).toHaveBeenCalledWith({ where: { id: "a1", state: "PENDING" }, data: expect.objectContaining({ state: "PUBLISHED", decidedById: "adm", publishedAt: expect.any(Date) }) });
    m.updateMany.mockResolvedValueOnce({ count: 0 });
    await expect(decideAnnouncement("a1", "PUBLISHED")).rejects.toThrow(/already decided/);
  });

  it("shows employees published items plus their own, and admins the queue too", async () => {
    const row = (id: string, state: string, authorId: string, reads: unknown[] = []) => ({ id, title: id, body: "b", state, authorId, publishedAt: state === "PUBLISHED" ? new Date("2026-12-01") : null, createdAt: new Date("2026-11-30"), decisionNote: null, author: { name: authorId }, reads });
    m.findMany.mockResolvedValue([row("p1", "PUBLISHED", "adm"), row("p2", "PUBLISHED", "adm", [{ userId: "e1" }]), row("w1", "PENDING", "e1"), row("r1", "PENDING", "e2")]);
    m.user.mockResolvedValue({ id: "e1", role: "EMPLOYEE", locale: "en" });
    let r = await listAnnouncements();
    expect(r.published.map((a) => [a.id, a.unread])).toEqual([["p1", true], ["p2", false]]);
    expect(r.unread).toBe(1);
    expect(r.waiting).toEqual([]);
    expect(r.mine.map((a) => a.id)).toEqual(["w1"]);
    expect(m.findMany.mock.calls[0][0].where.OR).toHaveLength(2);
    m.user.mockResolvedValue({ id: "adm", role: "ADMIN", locale: "en" });
    r = await listAnnouncements();
    expect(r.waiting.map((a) => a.id)).toEqual(["w1", "r1"]);
    expect(m.findMany.mock.calls[1][0].where.OR).toHaveLength(3);
  });

  it("marks only published announcements as read, once each", async () => {
    m.user.mockResolvedValue({ id: "e1", role: "EMPLOYEE", locale: "en" });
    m.findMany.mockResolvedValue([{ id: "p1" }]);
    await markAnnouncementsRead(["p1", "p1", "draft", 7 as unknown as string]);
    expect(m.findMany).toHaveBeenCalledWith({ where: { id: { in: ["p1", "draft"] }, state: "PUBLISHED" }, select: { id: true } });
    expect(m.createMany).toHaveBeenCalledWith({ data: [{ announcementId: "p1", userId: "e1" }], skipDuplicates: true });
  });

  it("counts unread without ever throwing", async () => {
    m.count.mockResolvedValueOnce(3);
    expect(await unreadAnnouncementCount("e1")).toBe(3);
    m.count.mockRejectedValueOnce(new Error("db down"));
    expect(await unreadAnnouncementCount("e1")).toBe(0);
  });
});
