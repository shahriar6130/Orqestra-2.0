import { describe, expect, it } from "vitest";
import { ACTIVITY, ACTIVITY_CATEGORIES, describeActivity, subjectLabel, verbsInCategory } from "./activity-labels";
import { EVENT_VERBS } from "../server/events";

describe("activity labels (issue #43)", () => {
  it("has a readable sentence and category for every audit event the app can write", () => {
    for (const verb of EVENT_VERBS) expect(ACTIVITY[verb], verb).toBeDefined();
  });
  it("never shows raw event names for unknown verbs", () => {
    expect(describeActivity("report.published")).toEqual({ text: "report published", category: null });
    expect(describeActivity("user.signed_in").text).toBe("signed in");
  });
  it("covers every category with at least one verb", () => {
    for (const c of Object.keys(ACTIVITY_CATEGORIES) as (keyof typeof ACTIVITY_CATEGORIES)[]) expect(verbsInCategory(c).length).toBeGreaterThan(0);
  });
  it("names record types in plain words", () => {
    expect(subjectLabel("LeaveRequest")).toBe("Leave request");
    expect(subjectLabel("SomeNewThing")).toBe("Some New Thing");
  });
});
