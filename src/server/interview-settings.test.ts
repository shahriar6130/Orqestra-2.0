import { describe, expect, it } from "vitest";
import { DEFAULT_INTERVIEW_SETTINGS, InterviewSettingsSchema } from "./interview-settings";

describe("interview settings", () => {
  it("allows everything by default", () => expect(InterviewSettingsSchema.parse({})).toEqual(DEFAULT_INTERVIEW_SETTINGS));
  it("accepts voice only, typing only, and fully off", () => {
    expect(InterviewSettingsSchema.safeParse({ voice: true, typing: false }).success).toBe(true);
    expect(InterviewSettingsSchema.safeParse({ voice: false, typing: true }).success).toBe(true);
    expect(InterviewSettingsSchema.safeParse({ enabled: false, voice: false, typing: false }).success).toBe(true);
  });
  it("refuses a live interview with no way to answer", () => {
    const r = InterviewSettingsSchema.safeParse({ enabled: true, voice: false, typing: false });
    expect(r.success).toBe(false);
  });
});
