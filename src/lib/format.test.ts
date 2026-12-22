import { describe, expect, it } from "vitest";
import { fmtDate, fmtDateTime, fmtMonth, fmtTime, todayIn } from "@/lib/format";

// 2026-12-09T18:30:00Z is 00:30 on 10 December in Dhaka (UTC+6), so a wrong zone changes the day too.
const ISO = "2026-12-09T18:30:00Z";
const BENGALI_DIGITS = /[০-৯]/;

describe("format helpers", () => {
  it("shows Dhaka time in both locales with Western digits", () => {
    for (const l of ["en", "bn"] as const) {
      expect(fmtTime(ISO, "Asia/Dhaka", l)).toBe("00:30");
      expect(fmtTime(ISO, undefined, l)).toBe("00:30");
      expect(fmtDate(ISO, "Asia/Dhaka", l)).toMatch(/10/);
      expect(fmtDate(ISO, "Asia/Dhaka", l)).not.toMatch(BENGALI_DIGITS);
      expect(fmtDateTime(ISO, "Asia/Dhaka", l)).toMatch(/10.*00:30/);
      expect(fmtDateTime(ISO, "Asia/Dhaka", l)).not.toMatch(BENGALI_DIGITS);
    }
  });
  it("keeps English output unchanged and localises names in Bangla", () => {
    expect(fmtDate("2026-12-09")).toBe("Wed 9 Dec");
    expect(fmtDate("2026-12-09", "Asia/Dhaka", "bn")).toMatch(/[ঀ-৿]/);
    expect(fmtMonth("2026-12", "en")).toBe("December 2026");
    expect(fmtMonth("2026-12", "bn")).toMatch(/[ঀ-৿].*2026/);
  });
  it("shows a dash for a missing time", () => {
    expect(fmtTime(null, "Asia/Dhaka", "bn")).toBe("–");
  });
});

describe("today in the organisation's zone", () => {
  it("is already the next day in Dhaka late in the evening UTC", () => {
    expect(todayIn("Asia/Dhaka", new Date("2026-12-22T21:44:00Z"))).toBe("2026-12-23");
    expect(todayIn("Asia/Dhaka", new Date("2026-12-22T17:59:00Z"))).toBe("2026-12-22");
    expect(todayIn("UTC", new Date("2026-12-22T21:44:00Z"))).toBe("2026-12-22");
  });
  it("defaults to Dhaka and returns a plain date", () => {
    expect(todayIn()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
