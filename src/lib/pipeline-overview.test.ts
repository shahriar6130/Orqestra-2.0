import { describe, expect, it } from "vitest";
import { summarisePipeline, type PipelineApp, type PipelineInterview, type PipelineOffer } from "./pipeline-overview";

const now = new Date("2026-12-18T06:00:00Z");
const app = (o: Partial<PipelineApp>): PipelineApp => ({ id: "a", name: "Nadia", jobId: "j1", jobTitle: "Engineer", stage: "APPLIED", stageChangedAt: "2026-12-17T00:00:00Z", createdAt: "2026-12-10T00:00:00Z", ...o });

describe("pipeline overview (issues #39, #48)", () => {
  const apps = [
    app({ id: "1" }),
    app({ id: "2", name: "Rafiq", stage: "SCREEN", stageChangedAt: "2026-12-05T00:00:00Z" }),
    app({ id: "3", name: "Mim", stage: "INTERVIEW", stageChangedAt: "2026-12-10T00:00:00Z" }),
    app({ id: "4", name: "Sam", stage: "HIRED", createdAt: "2026-11-01T00:00:00Z", stageChangedAt: "2026-12-01T00:00:00Z" }),
    app({ id: "5", name: "Old", stage: "HIRED", createdAt: "2026-09-01T00:00:00Z", stageChangedAt: "2026-10-01T00:00:00Z" }),
    app({ id: "6", name: "No", stage: "REJECTED", stageChangedAt: "2026-11-01T00:00:00Z" }),
  ];
  const interviews: PipelineInterview[] = [
    { id: "i1", applicationId: "3", name: "Mim", jobTitle: "Engineer", scheduledAt: "2026-12-20T05:00:00Z", mode: "video" },
    { id: "i2", applicationId: "2", name: "Rafiq", jobTitle: "Engineer", scheduledAt: "2026-12-19T05:00:00Z", mode: "onsite" },
    { id: "i3", applicationId: "1", name: "Past", jobTitle: "Engineer", scheduledAt: "2026-12-01T05:00:00Z", mode: "video" },
    { id: "i4", applicationId: "1", name: "Far", jobTitle: "Engineer", scheduledAt: "2027-02-01T05:00:00Z", mode: "video" },
  ];
  const offers: PipelineOffer[] = [{ applicationId: "4", state: "ACCEPTED" }, { applicationId: "5", state: "DECLINED" }, { applicationId: "3", state: "SENT" }, { applicationId: "2", state: "DRAFT" }];
  const o = summarisePipeline(apps, interviews, offers, now);

  it("counts every stage and the headline numbers", () => {
    expect(o.counts).toEqual({ APPLIED: 1, SCREEN: 1, INTERVIEW: 1, OFFER: 0, HIRED: 2, REJECTED: 1 });
    expect(o.kpis).toMatchObject({ active: 3, hiredThisMonth: 1, hiredTotal: 2, rejected: 1, offersOut: 1, offerAcceptance: 50, interviewsNext14: 2 });
    expect(o.kpis.avgDaysToHire).toBe(30);
  });

  it("lists upcoming interviews in time order, within 14 days only", () => {
    expect(o.upcoming.map((i) => i.id)).toEqual(["i2", "i1"]);
  });

  it("flags only people who waited past the stage limit, longest first", () => {
    expect(o.attention).toEqual([{ id: "2", name: "Rafiq", jobTitle: "Engineer", stage: "SCREEN", days: 13 }]);
  });

  it("handles an empty pipeline", () => {
    const e = summarisePipeline([], [], [], now);
    expect(e.kpis).toMatchObject({ active: 0, avgDaysToHire: null, offerAcceptance: null });
    expect(e.attention).toEqual([]);
  });
});
