import { expect, it } from "vitest";
import { HANDOVER_SPEC } from "@/server/ai/providers/fixtures";
import { renderSpec, workflowSteps } from "./render-spec";

it("maps every filter, schedule and proposal template from a validated version", () => {
  const steps = workflowSteps(HANDOVER_SPEC, "en", "Asia/Dhaka");
  expect(steps?.trigger).toContain("09:00");
  expect(steps?.filters).toHaveLength(4);
  expect(steps?.output).toContain(HANDOVER_SPEC.output.body);
  expect(workflowSteps({ ...HANDOVER_SPEC, source: "invalid" }, "en", "UTC")).toBeNull();
});

it("describes the handover rule directly from its conditions, schedule, recipient and limits", () => {
  expect(Object.fromEntries(renderSpec(HANDOVER_SPEC))).toMatchObject({
    "Picks records where": "kind is HANDOVER and state is OPEN and successor accepted at has no value and last working day is due within 5 working days",
    Runs: "Every working weekday at 09:00",
    Creates: "a task proposal for the person’s manager",
    Limits: "Up to 20 per run and 20 per day",
  });
});
