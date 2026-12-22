import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  me: vi.fn(),
  user: { findMany: vi.fn() },
  mail: { findMany: vi.fn(), count: vi.fn(), create: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
  rec: { updateMany: vi.fn(), count: vi.fn() },
}));
vi.mock("@/server/guard", () => ({ requireRole: async () => m.me() }));
vi.mock("@/server/db", () => ({ db: { user: m.user, mail: m.mail, mailRecipient: m.rec } }));

import { deleteConversation, getConversation, listConversations, listPeople, MessageError, sendMessage, unreadMessageCount } from "./messages";

const u = (id: string, name: string, dept: string | null, title: string | null = null) => ({ id, name, employee: { title, department: dept ? { name: dept } : null } });
const ann = u("ann", "Ann", "HR"), bob = u("bob", "Bob", "Finance", "Accountant"), cat = u("cat", "Cat", "Finance");
const mail = (id: string, thread: string, from: ReturnType<typeof u>, to: { u: ReturnType<typeof u>; read?: Date | null }[], body: string, at: string) => ({
  id, threadId: thread, body, createdAt: new Date(at), senderId: from.id, sender: from, recipients: to.map((r) => ({ userId: r.u.id, readAt: r.read ?? null, user: r.u })),
});

beforeEach(() => {
  vi.resetAllMocks();
  m.me.mockResolvedValue({ id: "ann", role: "ADMIN" });
  m.user.findMany.mockResolvedValue([{ id: "bob" }, { id: "cat" }]);
  m.mail.count.mockResolvedValue(0);
  m.mail.create.mockResolvedValue({ id: "m1" });
});

describe("who you can message", () => {
  it("lists colleagues with their department and title", async () => {
    m.user.findMany.mockResolvedValue([bob, u("dan", "Dan", null)]);
    expect(await listPeople()).toEqual([{ id: "bob", name: "Bob", title: "Accountant", department: "Finance" }, { id: "dan", name: "Dan", title: null, department: null }]);
  });
});

describe("conversations", () => {
  it("groups by thread, shows who it is with (department included) and counts unread", async () => {
    m.mail.findMany.mockResolvedValue([
      mail("3", "t1", bob, [{ u: ann }], "Latest", "2026-12-20T10:00:00Z"),
      mail("2", "t1", ann, [{ u: bob }, { u: cat }], "Earlier", "2026-12-20T09:00:00Z"),
      mail("4", "t2", cat, [{ u: ann, read: new Date() }], "Old read", "2026-12-19T09:00:00Z"),
    ]);
    const list = await listConversations();
    expect(list.map((c) => c.threadId)).toEqual(["t1", "t2"]);
    expect(list[0].others.map((p) => `${p.name}/${p.department}`)).toEqual(["Bob/Finance", "Cat/Finance"]);
    expect(list[0]).toMatchObject({ snippet: "Latest", unread: 1, lastFromMe: false });
    expect(list[1]).toMatchObject({ unread: 0 });
  });
  it("searches by person, department and text", async () => {
    m.mail.findMany.mockResolvedValue([mail("1", "t1", bob, [{ u: ann }], "Budget", "2026-12-20T10:00:00Z"), mail("2", "t2", cat, [{ u: ann }], "Lunch", "2026-12-20T11:00:00Z")]);
    expect((await listConversations("finance")).length).toBe(2);
    expect((await listConversations("budget")).map((c) => c.threadId)).toEqual(["t1"]);
    expect(await listConversations("nobody")).toEqual([]);
  });
  it("opens a conversation oldest first, marks it read, and says nothing for strangers", async () => {
    m.mail.findMany.mockResolvedValue([mail("1", "t1", bob, [{ u: ann }], "Hi", "2026-12-20T09:00:00Z"), mail("2", "t1", ann, [{ u: bob }], "Hello", "2026-12-20T09:05:00Z")]);
    const v = await getConversation("t1");
    expect(v?.messages.map((x) => `${x.mine ? "me" : x.from.name}:${x.body}`)).toEqual(["Bob:Hi", "me:Hello"]);
    expect(v?.others).toHaveLength(1);
    expect(m.rec.updateMany).toHaveBeenCalledWith({ where: { userId: "ann", readAt: null, mail: { threadId: "t1" } }, data: { readAt: expect.any(Date) } });
    m.mail.findMany.mockResolvedValue([]);
    expect(await getConversation("nope")).toBeNull();
  });
});

describe("sending", () => {
  it("starts a conversation with the chosen people", async () => {
    m.mail.findMany.mockResolvedValue([]);
    expect(await sendMessage({ to: ["bob", "cat", "ann", "bob"], body: " Hello " })).toBe("m1");
    const data = m.mail.create.mock.calls[0][0].data;
    expect(data).toMatchObject({ senderId: "ann", body: "Hello", threadId: "pending" });
    expect(data.recipients.create).toEqual([{ userId: "bob", kind: "TO" }, { userId: "cat", kind: "TO" }]);
    expect(m.mail.update).toHaveBeenCalledWith({ where: { id: "m1" }, data: { threadId: "m1" } });
  });
  it("continues the earlier conversation with exactly the same people", async () => {
    m.user.findMany.mockResolvedValue([{ id: "bob" }]);
    m.mail.findMany.mockResolvedValue([mail("1", "t9", bob, [{ u: ann }], "Hi", "2026-12-20T09:00:00Z"), mail("2", "t8", ann, [{ u: bob }, { u: cat }], "Group", "2026-12-20T08:00:00Z")]);
    await sendMessage({ to: ["bob"], body: "Again" });
    expect(m.mail.create.mock.calls[0][0].data).toMatchObject({ threadId: "t9" });
    expect(m.mail.update).not.toHaveBeenCalled();
  });
  it("replies to everyone already in the conversation", async () => {
    m.mail.findMany.mockResolvedValue([mail("1", "t8", ann, [{ u: bob }, { u: cat }], "Group", "2026-12-20T08:00:00Z")]);
    await sendMessage({ threadId: "t8", body: "Thanks" });
    expect(m.mail.create.mock.calls[0][0].data.recipients.create.map((r: { userId: string }) => r.userId).sort()).toEqual(["bob", "cat"]);
  });
  it("refuses an empty message, nobody chosen, strangers' conversations, unavailable people and floods", async () => {
    await expect(sendMessage({ to: ["bob"], body: "  " })).rejects.toThrow(MessageError);
    await expect(sendMessage({ to: [], body: "Hi" })).rejects.toThrow(/Choose who/);
    await expect(sendMessage({ to: ["ann"], body: "Hi" })).rejects.toThrow(/Choose who/);
    m.mail.findMany.mockResolvedValue([]);
    await expect(sendMessage({ threadId: "x", body: "Hi" })).rejects.toThrow(/not available/);
    m.user.findMany.mockResolvedValue([{ id: "bob" }]);
    await expect(sendMessage({ to: ["bob", "cat"], body: "Hi" })).rejects.toThrow(/not available/);
    m.user.findMany.mockResolvedValue([{ id: "bob" }, { id: "cat" }]);
    m.mail.count.mockResolvedValue(20);
    await expect(sendMessage({ to: ["bob"], body: "Hi" })).rejects.toThrow(/very fast/);
    expect(m.mail.create).not.toHaveBeenCalled();
  });
});

describe("deleting and the badge", () => {
  it("hides the conversation for you only", async () => {
    await deleteConversation("t1");
    expect(m.rec.updateMany).toHaveBeenCalledWith({ where: { userId: "ann", mail: { threadId: "t1" } }, data: { folder: "TRASH" } });
    expect(m.mail.updateMany).toHaveBeenCalledWith({ where: { threadId: "t1", senderId: "ann" }, data: { senderTrashedAt: expect.any(Date) } });
  });
  it("counts unread and never throws", async () => {
    m.rec.count.mockResolvedValue(3); expect(await unreadMessageCount("ann")).toBe(3);
    m.rec.count.mockRejectedValue(new Error("db")); expect(await unreadMessageCount("ann")).toBe(0);
  });
});
