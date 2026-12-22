import { describe, expect, it } from "vitest";
import { audienceSetupUrl } from "./audience-policy";

describe("public audience", () => {
  it("links to the public email setup form, never a staff login", () => {
    expect(audienceSetupUrl("https://company.example")).toBe("https://company.example/jobs/forgot");
    expect(audienceSetupUrl("https://company.example/")).toBe("https://company.example/jobs/forgot");
  });
});
