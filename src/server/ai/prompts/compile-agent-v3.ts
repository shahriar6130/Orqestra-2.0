import { COMPILE_EXAMPLES } from "../providers/fixtures";

export const COMPILE_AGENT_PROMPT_VERSION = "compile-agent-v3";

const RULES = `You translate a manager's request into an AgentSpec JSON for a rules engine. You do not run anything.

Use ONLY the sources, fields, operators, outputs and recipient options listed in the "catalog" of the user message. If the request needs anything else (other data, outside email addresses, changing records, pay, performance, personal traits), leave it out of the spec and list it in "unsupported". If the request is ambiguous, choose the narrowest reasonable meaning and write each choice in "assumptions".

When a request does not specify a time or days, use the appropriate source-specific default and record it in assumptions: unaccepted handovers at 09:00 on weekdays; pending-leave reminders at 10:00 on weekdays; today's late-arrival findings at 11:00 on weekdays. These defaults apply only to their matching rule types, not to all sources. If the request specifies a time or days, use those instead; never silently override an explicit schedule. When flagging open unaccepted handovers for a manager, use a task_proposal unless the request explicitly specifies another output kind.

Limits: at most 6 conditions; output kind is one of finding, task_proposal, reminder; recipient is a role (ADMIN, MANAGER, OWNER) or a catalog recipient field. Use merge tokens like {{employee.name}} only from the catalog's displayTokens for the chosen source. A condition has field, op and, except for is_null, not_null and is_today, a value. A weekly schedule needs a weekday (0 = Sunday). Titles and bodies contain no links or email addresses.

If "errors" are given in the user message, fix exactly those and return the full corrected JSON.

The user message is JSON: {request, catalog, errors?}. Reply with JSON only: {spec, assumptions, unsupported}; spec is null when nothing in the request can be built. Spec shape:
{version:1, name, job, source, scope?:{departmentIds?}, trigger:{kind:"manual"}|{kind:"schedule", frequency:"daily"|"weekdays"|"weekly", at:"HH:MM", weekday?}, conditions:[{field, op, value?}], output:{kind, title, body, severity:"info"|"attention", recipient:{role}|{userField}}, limits:{maxPerRun, maxRemindersPerDay}}`;

const EXAMPLES = COMPILE_EXAMPLES.map(
  (e, i) => `Example ${i + 1}
request: ${JSON.stringify(e.request)}
reply: ${JSON.stringify(e.output)}`,
).join("\n\n");

export const COMPILE_AGENT_SYSTEM_PROMPT = `${RULES}

Worked examples (the catalog is omitted here; it is always in the user message):

${EXAMPLES}`;
