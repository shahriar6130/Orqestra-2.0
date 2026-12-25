import type { AgentSpec } from "@/lib/agent-spec";
import { agentText } from "@/lib/agent-text";
import { CATALOG, checkSpec } from "./catalog";

const weekdays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const operators = {
  eq: "is", neq: "is not", lt: "is less than", lte: "is at most", gt: "is greater than",
  gte: "is at least", in: "is one of", is_null: "has no value", not_null: "has a value",
  older_than_days: "is older than", due_within_working_days: "is due within", is_today: "is today",
};
const kinds = { finding: "a finding", task_proposal: "a task proposal", reminder: "a reminder" };
const recipients = { MANAGER: "the person’s manager", ADMIN: "administrators", OWNER: "owners" };
const recipientFields: Record<string, string> = {
  "employee.userId": "the employee",
  "employee.manager.userId": "the employee’s manager",
  "case.employee.manager.userId": "the departing employee’s manager",
  "owner.userId": "the person who owns the task",
};

function plainField(field: string) {
  return field.replaceAll(".", " ").replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase();
}

function describeRule(spec: AgentSpec, locale = "en") {
  const tr = (text: string, values?: Record<string, string | number>) => agentText(locale, text, values);
  const { trigger, conditions, output, limits } = spec;
  const schedule = trigger.kind === "manual" ? tr("When run manually") :
    trigger.frequency === "weekly" ? tr("Every {weekday} at {time}", { weekday: tr(weekdays[trigger.weekday!]), time: trigger.at }) :
    tr(trigger.frequency === "weekdays" ? "Every working weekday at {time}" : "Every day at {time}", { time: trigger.at });
  const filters = conditions.map(({ field, op, value }) => {
    const suffix = op === "older_than_days" ? ` ${tr("days")}` : op === "due_within_working_days" ? ` ${tr("working days")}` : "";
    const shown = Array.isArray(value) ? value.map((entry) => tr(String(entry))).join(", ") : value;
    const subject = tr(plainField(field));
    return `${subject} ${tr(operators[op])}${shown === undefined ? "" : ` ${tr(String(shown))}${suffix}`}`;
  });
  const recipient = "role" in output.recipient
    ? recipients[output.recipient.role] : recipientFields[output.recipient.userField];
  return {
    source: tr(CATALOG[spec.source].label), filters, schedule,
    creates: tr("{kind} for {recipient}", { kind: tr(kinds[output.kind]), recipient: tr(recipient ?? "No recipient") }),
    limits: tr("Up to {run} per run and {day} per day", { run: limits.maxPerRun, day: limits.maxRemindersPerDay }),
  };
}

export function renderSpec(spec: AgentSpec, locale = "en") {
  const tr = (text: string, values?: Record<string, string | number>) => agentText(locale, text, values);
  const { source, filters, schedule, creates, limits } = describeRule(spec, locale);
  return [
    [tr("Looks at"), source],
    [tr("Picks records where"), filters.length ? filters.join(` ${tr("and")} `) : tr("No additional conditions apply")],
    ...(spec.scope?.departmentIds?.length ? [[tr("Department scope"), tr("{count} selected", { count: spec.scope.departmentIds.length })]] : []),
    [tr("Runs"), schedule], [tr("Creates"), creates], [tr("Limits"), limits],
  ];
}

export function workflowSteps(raw: unknown, locale: string, timezone: string) {
  const { spec } = checkSpec(raw);
  if (!spec) return null;
  const rule = describeRule(spec, locale);
  return {
    ...rule, job: spec.job, departments: spec.scope?.departmentIds ?? [],
    trigger: spec.trigger.kind === "manual" ? rule.schedule : `${rule.schedule} · ${timezone}`,
    output: [rule.creates, spec.output.title, spec.output.body, agentText(locale, spec.output.severity)],
  };
}
