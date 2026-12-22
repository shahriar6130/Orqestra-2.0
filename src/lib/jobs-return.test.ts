import { describe, expect, it } from "vitest";
import { jobsReturn } from "./jobs-return";

describe("where a visitor returns to after signing in", () => {
  it("allows the jobs site and the interview", () => {
    expect(jobsReturn("/jobs")).toBe("/jobs");
    expect(jobsReturn("/jobs/apply/abc?x=1")).toBe("/jobs/apply/abc?x=1");
    expect(jobsReturn("/interview/app_1")).toBe("/interview/app_1");
  });
  it("sends everything else to their applications", () => {
    for (const bad of ["https://evil.example", "//evil.example", "/\\evil", "/dashboard", "/jobsearch", "/interviewer/x", "/interview/x\r\nSet-Cookie: a=b", "", null, undefined]) expect(jobsReturn(bad), String(bad)).toBe("/jobs/me");
  });
});
