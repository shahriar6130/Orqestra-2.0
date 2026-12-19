import { describe, expect, it } from "vitest";
import { interviewMinutes, jobBlocks } from "./job-text";

describe("jobBlocks", () => {
  it("splits headings, bullets and paragraphs", () => {
    const b = jobBlocks("We build products.\n\nWhat you will do\n- Build things.\n- Review code.\n\nWhat we offer\nA hybrid week.");
    expect(b).toEqual([
      { kind: "p", text: "We build products." },
      { kind: "h", text: "What you will do" },
      { kind: "ul", items: ["Build things.", "Review code."] },
      { kind: "h", text: "What we offer" },
      { kind: "p", text: "A hybrid week." },
    ]);
  });
  it("keeps a long sentence as a paragraph", () => {
    expect(jobBlocks("Join our design studio and shape the look and feel of the products we build with clients.")[0].kind).toBe("p");
  });
  it("handles empty text", () => { expect(jobBlocks("")).toEqual([]); });
});

describe("interviewMinutes", () => {
  it("is at least ten", () => { expect(interviewMinutes(2)).toBe(10); expect(interviewMinutes(5)).toBe(20); });
});
