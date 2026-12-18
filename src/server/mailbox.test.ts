import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  me: vi.fn(),
  user: { findMany: vi.fn() },
  mail: { findUnique: vi.fn(), findMany: vi.fn(), count: vi.fn(), create: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
  rec: { findMany: vi.fn(), updateMany: vi.fn(), count: vi.fn() },
}));
vi.mock("@/server/guard", () => ({ requireRole: async () => m.me() }));
vi.mock("@/server/db", () => ({ db: { user: m.user, mail: m.mail, mailRecipient: m.rec } }));

import { composeMail, getMail, listMail, MailError, moveMail, unreadMailCount } from "./mailbox";

const input = { to: ["bob"], cc: ["cat"], subject: "Q4 plan", body: "Please review." };
beforeEach(() => {
  vi.resetAllMocks();
  m.me.mockResolvedValue({ id: "ann", role: "ADMIN" });
  m.user.findMany.mockResolvedValue([{ id: "bob" }, { id: "cat" }]);
  m.mail.count.mockResolvedValue(0);
  m.mail.create.mockResolvedValue({ id: "m1" });
});

describe("sending mail", () => {
  it("stores To and Cc recipients and starts a thread named after itself", async () => {
    expect(await composeMail(input)).toBe("m1");
    const data = m.mail.create.mock.calls[0][0].data;
    expect(data).toMatchObject({ senderId: "ann", subject: "Q4 plan", replyToId: null });
    expect(data.recipients.create).toEqual([{ userId: "bob", kind: "TO" }, { userId: "cat", kind: "CC" }]);
    expect(m.mail.update).toHaveBeenCalledWith({ where: { id: "m1" }, data: { threadId: "m1" } });
  });

  it("keeps a reply in the parent's thread, only if the sender took part", async () => {
    m.user.findMany.mockResolvedValue([{ id: "bob" }]);
    m.mail.findUnique.mockResolvedValue({ id: "p1", threadId: "t1", senderId: "bob", recipients: [{ userId: "ann" }] });
    await composeMail({ ...input, to: ["bob"], cc: [], replyToId: "p1" });
    expect(m.mail.create.mock.calls[0][0].data).toMatchObject({ threadId: "t1", replyToId: "p1" });
    expect(m.mail.update).not.toHaveBeenCalled();
    m.mail.create.mockClear();
    m.mail.findUnique.mockResolvedValue({ id: "p2", threadId: "t2", senderId: "zed", recipients: [{ userId: "yan" }] });
    await composeMail({ ...input, to: ["bob"], cc: [], replyToId: "p2" });
    expect(m.mail.create.mock.calls[0][0].data).toMatchObject({ threadId: "pending", replyToId: null });
  });

  it("refuses bad input, unavailable people and bursts before writing", async () => {
    await expect(composeMail({ ...input, to: [] })).rejects.toThrow(MailError);
    m.user.findMany.mockResolvedValue([{ id: "bob" }]);
    await expect(composeMail(input)).rejects.toThrow(/not available/);
    m.user.findMany.mockResolvedValue([{ id: "bob" }, { id: "cat" }]);
    m.mail.count.mockResolvedValue(20);
    await expect(composeMail(input)).rejects.toThrow(/very fast/);
    expect(m.mail.create).not.toHaveBeenCalled();
  });
});

describe("reading mail", () => {
  const rec = (userId: string, folder = "INBOX") => ({ kind: "TO", userId, folder, user: { id: userId, name: userId } });
  const mail = (o = {}) => ({ id: "m1", threadId: "t1", subject: "S", body: "B", createdAt: new Date("2026-12-18T08:00:00Z"), senderId: "bob", senderTrashedAt: null, sender: { id: "bob", name: "Bob" }, recipients: [rec("ann")], ...o });

  it("opens mail for a recipient and marks it read", async () => {
    m.mail.findUnique.mockResolvedValue(mail());
    m.mail.findMany.mockResolvedValue([mail()]);
    const v = await getMail("m1");
    expect(v).toMatchObject({ folder: "inbox", selected: { subject: "S", mine: false } });
    expect(m.rec.updateMany).toHaveBeenCalledWith({ where: { mailId: "m1", userId: "ann", readAt: null }, data: { readAt: expect.any(Date) } });
  });

  it("shows the sender their own copy without marking anything read", async () => {
    m.mail.findUnique.mockResolvedValue(mail({ senderId: "ann", sender: { id: "ann", name: "Ann" }, recipients: [rec("bob")] }));
    m.mail.findMany.mockResolvedValue([]);
    expect((await getMail("m1"))?.folder).toBe("sent");
    expect(m.rec.updateMany).not.toHaveBeenCalled();
  });

  it("hides mail from people who are neither sender nor recipient", async () => {
    m.mail.findUnique.mockResolvedValue(mail({ recipients: [rec("zed")] }));
    expect(await getMail("m1")).toBeNull();
    m.mail.findUnique.mockResolvedValue(null);
    expect(await getMail("nope")).toBeNull();
  });
});

describe("folders", () => {
  it("lists a folder with unread state, and Sent as 'To: names'", async () => {
    m.rec.findMany.mockResolvedValue([{ readAt: null, mail: { id: "m1", threadId: "t1", subject: "S", body: "Body text", createdAt: new Date(), sender: { name: "Bob" } } }]);
    expect(await listMail("inbox")).toEqual([expect.objectContaining({ id: "m1", unread: true, who: "Bob", snippet: "Body text" })]);
    expect(m.rec.findMany.mock.calls[0][0].where).toMatchObject({ userId: "ann", folder: "INBOX" });
    m.mail.findMany.mockResolvedValue([{ id: "m2", threadId: "t2", subject: "S2", body: "x", createdAt: new Date(), recipients: [{ user: { name: "A" } }, { user: { name: "B" } }, { user: { name: "C" } }] }]);
    expect((await listMail("sent"))[0]).toMatchObject({ who: "To: A, B +1", unread: false });
  });

  it("moves a received mail, and trashes a sent one by hiding the sender's copy", async () => {
    m.rec.updateMany.mockResolvedValue({ count: 1 });
    await moveMail("m1", "archive");
    expect(m.rec.updateMany).toHaveBeenCalledWith({ where: { mailId: "m1", userId: "ann" }, data: { folder: "ARCHIVE" } });
    m.rec.updateMany.mockResolvedValue({ count: 0 });
    await moveMail("m2", "trash");
    expect(m.mail.updateMany).toHaveBeenCalledWith({ where: { id: "m2", senderId: "ann" }, data: { senderTrashedAt: expect.any(Date) } });
  });

  it("counts unread for the sidebar badge and never throws", async () => {
    m.rec.count.mockResolvedValue(3);
    expect(await unreadMailCount("ann")).toBe(3);
    m.rec.count.mockRejectedValue(new Error("db down"));
    expect(await unreadMailCount("ann")).toBe(0);
  });
});
