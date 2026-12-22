import { vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("@/server/events", () => ({ emit: vi.fn(async () => ({})), EVENT_VERBS: [] }));
vi.mock("@/server/rights", () => ({ startAnonymisation: vi.fn(), exportApplicationData: vi.fn() }));
import { describe, expect, it } from "vitest";
import { aiInterviewEmail } from "./mail";

describe("aiInterviewEmail", () => {
  const mail = aiInterviewEmail({ candidateName: "Nadia Rahman", jobTitle: "Product Designer", organisation: "Orqestra", questions: 5, link: "https://orq.test/interview/app1" });
  it("names the role and the company and carries the link", () => {
    expect(mail.subject).toBe("Your interview for Product Designer at Orqestra is ready");
    expect(mail.text).toContain("https://orq.test/interview/app1");
    expect(mail.text).toContain("Dear Nadia Rahman,");
  });
  it("says the AI does not decide", () => { expect(mail.text).toMatch(/does not score you or decide anything/); });
});