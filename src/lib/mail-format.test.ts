import { describe, expect, it } from "vitest";
import { dayLabel, listStamp, preview } from "./mail-format";

describe("message helpers", () => {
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
