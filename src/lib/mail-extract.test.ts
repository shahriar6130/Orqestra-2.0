import { describe, expect, it } from "vitest";
import { extractCodes, extractLinks } from "./mail-extract";

describe("extractLinks", () => {
  it("finds links and strips trailing punctuation", () => {
    const t = "Open https://orq.test/jobs/verify?token=abc123.\nOr (https://orq.test/portal/xyz), thanks.";
    expect(extractLinks(t)).toEqual(["https://orq.test/jobs/verify?token=abc123", "https://orq.test/portal/xyz"]);
  });
  it("lists a repeated link once", () => { expect(extractLinks("http://a.test/x http://a.test/x")).toEqual(["http://a.test/x"]); });
  it("is empty when there is no link", () => { expect(extractLinks("no link here")).toEqual([]); });
});

describe("extractCodes", () => {
  it("finds standalone one-time codes", () => { expect(extractCodes("Your code is 482913. It works for 10 minutes.")).toEqual(["482913"]); });
  it("ignores digits inside links, dates and longer numbers", () => {
    expect(extractCodes("Visit https://orq.test/a/123456 on 2026-12-21, ref 12345678901.")).toEqual([]);
  });
});
