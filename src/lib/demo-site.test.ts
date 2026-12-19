import { describe, expect, it } from "vitest";
import { DEMO_LOCKED, demoLock, demoSite } from "./demo-site";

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
