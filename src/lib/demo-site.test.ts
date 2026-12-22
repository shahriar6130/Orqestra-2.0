import { describe, expect, it } from "vitest";
import { DEMO_LOCKED, demoLock, demoSite, safeLocalPath } from "./demo-site";

describe("public demo switch", () => {
  it("is off unless DEMO_SITE=1", () => {
    expect(demoSite({})).toBe(false);
    expect(demoSite({ DEMO_SITE: "0" })).toBe(false);
    expect(demoSite({ DEMO_SITE: "true" })).toBe(false);
    expect(demoSite({ DEMO_SITE: "1" })).toBe(true);
  });
  it("locks outgoing connections only in the demo", () => {
    expect(demoLock({})).toBeNull();
    expect(demoLock({ DEMO_SITE: "1" })).toBe(DEMO_LOCKED);
  });
});

describe("safeLocalPath", () => {
  it("allows only same-site paths under the given prefixes", () => {
    expect(safeLocalPath("/settings?tab=mail", ["/settings"])).toBe("/settings?tab=mail");
    expect(safeLocalPath("/jobs/abc", ["/jobs"])).toBe("/jobs/abc");
  });
  it("refuses other sites, other areas and tricks", () => {
    for (const bad of [null, "", "https://evil.test", "//evil.test", "/\\evil", "/settingsx", "/dashboard", "/jobs\r\nSet-Cookie: x"]) expect(safeLocalPath(bad, ["/settings", "/jobs"])).toBeNull();
  });
});
