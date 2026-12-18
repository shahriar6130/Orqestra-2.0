import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  user: { findFirst: vi.fn() }, conv: { findUnique: vi.fn(), create: vi.fn(), update: vi.fn() }, member: { findUnique: vi.fn(), update: vi.fn() },
  message: { count: vi.fn(), create: vi.fn() }, tx: vi.fn(),
}));
vi.mock("@/server/guard", () => ({ requireRole: async () => ({ id: "me", role: "EMPLOYEE", locale: "en" }) }));
vi.mock("@/server/db", () => ({ db: { user: m.user, conversation: m.conv, conversationMember: m.member, message: m.message, $transaction: m.tx } }));

import { MessageError, sendMessage, startConversation } from "./messages";

beforeEach(() => { vi.resetAllMocks(); });

describe("direct messages (issue #49)", () => {
  it("will not start a chat with yourself or with someone unavailable", async () => {
    await expect(startConversation("me")).rejects.toThrow(MessageError);
    m.user.findFirst.mockResolvedValue(null);
    await expect(startConversation("ghost")).rejects.toThrow(/not available/);
    expect(m.conv.create).not.toHaveBeenCalled();
  });

  it("reuses the one conversation for a pair, whoever starts it", async () => {
    m.user.findFirst.mockResolvedValue({ id: "zed" });
    m.conv.findUnique.mockResolvedValue({ id: "c1" });
    expect(await startConversation("zed")).toBe("c1");
    expect(m.conv.findUnique).toHaveBeenCalledWith({ where: { pairKey: "me:zed" }, select: { id: true } });
    expect(m.conv.create).not.toHaveBeenCalled();
  });

  it("creates it with both people as members, and recovers when both start at once", async () => {
    m.user.findFirst.mockResolvedValue({ id: "abe" });
    m.conv.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: "won" });
    m.conv.create.mockRejectedValueOnce(new Error("unique"));
    expect(await startConversation("abe")).toBe("won");
    expect(m.conv.create.mock.calls[0][0].data).toMatchObject({ pairKey: "abe:me", members: { create: [{ userId: "me" }, { userId: "abe" }] } });
  });

  it("only members can send, and empty text is refused before anything is written", async () => {
    m.member.findUnique.mockResolvedValue(null);
    await expect(sendMessage("c1", "hello")).rejects.toThrow(/not available/);
    await expect(sendMessage("c1", "   ")).rejects.toThrow(/Write a message/);
    expect(m.tx).not.toHaveBeenCalled();
  });

  it("slows down floods", async () => {
    m.member.findUnique.mockResolvedValue({ userId: "me" });
    m.message.count.mockResolvedValue(30);
    await expect(sendMessage("c1", "hi")).rejects.toThrow(/very fast/);
    expect(m.tx).not.toHaveBeenCalled();
  });

  it("saves the message, bumps the conversation and marks it read for the sender", async () => {
    m.member.findUnique.mockResolvedValue({ userId: "me" });
    m.message.count.mockResolvedValue(0);
    await sendMessage("c1", "  hi there ");
    expect(m.message.create.mock.calls[0][0].data).toMatchObject({ conversationId: "c1", senderId: "me", body: "hi there" });
    expect(m.tx).toHaveBeenCalledOnce();
  });
});
