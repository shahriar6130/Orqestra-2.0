import { describe, expect, it } from "vitest";
import { cleanMessage, dayLabel, MESSAGE_MAX, pairKey, preview } from "./messaging";

describe("messaging helpers (issue #49)", () => {
  it("makes one key per pair whoever starts", () => {
    expect(pairKey("b", "a")).toBe(pairKey("a", "b"));
    expect(pairKey("a", "b")).toBe("a:b");
  });
  it("trims, normalises line breaks and refuses empty or oversized text", () => {
    expect(cleanMessage("  hi\r\nthere  ")).toEqual({ ok: true, body: "hi\nthere" });
    expect(cleanMessage("   ")).toEqual({ ok: false, error: "Write a message first." });
    expect(cleanMessage(undefined).ok).toBe(false);
    expect(cleanMessage("x".repeat(MESSAGE_MAX + 1)).ok).toBe(false);
    expect(cleanMessage("x".repeat(MESSAGE_MAX)).ok).toBe(true);
  });
  it("previews on one line", () => {
    expect(preview("a\n\n  b")).toBe("a b");
    expect(preview("x".repeat(100), 10)).toBe("xxxxxxxxx…");
  });
  it("labels days in the company time zone", () => {
    const now = new Date("2026-12-18T10:00:00Z");
    expect(dayLabel("2026-12-18T08:00:00Z", now)).toBe("Today");
    expect(dayLabel("2026-12-17T08:00:00Z", now)).toBe("Yesterday");
    expect(dayLabel("2026-11-01T08:00:00Z", now)).toBe("1 Nov 2026");
    expect(dayLabel("2026-12-17T20:00:00Z", now)).toBe("Today"); // already 18 Dec in Dhaka (+06)
  });
});
