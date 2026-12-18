import { describe, expect, it } from "vitest";
import { BODY_MAX, cleanCompose, dayLabel, listStamp, preview, quoteBody, RECIPIENTS_MAX, replySubject } from "./mail-format";

const ok = { to: ["a"], cc: [], subject: "Budget", body: "Hello" };

describe("mail rules", () => {
  it("needs a recipient other than yourself, and a body", () => {
    expect(cleanCompose({ ...ok, to: [] }, "me")).toEqual({ ok: false, error: "Add at least one person in To." });
    expect(cleanCompose({ ...ok, to: ["me"] }, "me").ok).toBe(false);
    expect(cleanCompose({ ...ok, body: "  " }, "me")).toEqual({ ok: false, error: "Write the message first." });
    expect(cleanCompose({ ...ok, to: "a" as unknown, cc: undefined }, "me").ok).toBe(false);
  });

  it("tidies recipients, subject and body", () => {
    const r = cleanCompose({ to: ["a", "a", "me", " b "], cc: ["b", "c", "c"], subject: "  Q4   plan \n ", body: "hi\r\nthere  " }, "me");
    expect(r).toEqual({ ok: true, value: { to: ["a", "b"], cc: ["c"], subject: "Q4 plan", body: "hi\nthere" } });
    expect(cleanCompose({ ...ok, subject: "   " }, "me")).toMatchObject({ ok: true, value: { subject: "(no subject)" } });
  });

  it("limits size and audience", () => {
    expect(cleanCompose({ ...ok, body: "x".repeat(BODY_MAX + 1) }, "me").ok).toBe(false);
    expect(cleanCompose({ ...ok, subject: "s".repeat(201) }, "me").ok).toBe(false);
    expect(cleanCompose({ ...ok, to: Array.from({ length: RECIPIENTS_MAX + 1 }, (_, i) => `u${i}`) }, "me").ok).toBe(false);
  });

  it("replies with one Re: and quotes the original", () => {
    expect(replySubject("Budget")).toBe("Re: Budget");
    expect(replySubject("Re: Budget")).toBe("Re: Budget");
    expect(quoteBody("Ann", "18 Dec", "a\nb")).toBe("\n\nOn 18 Dec, Ann wrote:\n> a\n> b");
  });

  it("previews on one line and labels days in the company time zone", () => {
    expect(preview("a\n\n  b")).toBe("a b");
    expect(preview("x".repeat(100), 10)).toBe("xxxxxxxxx…");
    const now = new Date("2026-12-18T10:00:00Z");
    expect(dayLabel("2026-12-17T20:00:00Z", now)).toBe("Today"); // already 18 Dec in Dhaka (+06)
    expect(listStamp("2026-12-18T08:00:00Z", now)).toBe("14:00");
    expect(listStamp("2026-12-17T08:00:00Z", now)).toBe("Yesterday");
    expect(listStamp("2026-11-01T08:00:00Z", now)).toBe("1 Nov 2026");
  });
});
