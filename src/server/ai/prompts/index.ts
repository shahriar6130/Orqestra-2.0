import { ASSISTANT_PROMPT_VERSION, ASSISTANT_SYSTEM_PROMPT } from "./assistant-v1";
import { COMPILE_AGENT_PROMPT_VERSION, COMPILE_AGENT_SYSTEM_PROMPT } from "./compile-agent-v3";
import { DRAFT_CRITERIA_PROMPT_VERSION, DRAFT_CRITERIA_SYSTEM_PROMPT } from "./draft-criteria-v2";
import { EVALUATE_PROMPT_VERSION, EVALUATE_SYSTEM_PROMPT } from "./evaluate-v1";
import { INTERVIEW_ASSESS_SYSTEM_PROMPT, INTERVIEW_PROMPT_VERSION, INTERVIEW_TURN_SYSTEM_PROMPT } from "./interview-v1";
import type { TaskName } from "../providers/types";

export const PROMPTS: Record<TaskName, { version: string; system: string }> = {
  evaluate: { version: EVALUATE_PROMPT_VERSION, system: EVALUATE_SYSTEM_PROMPT },
  "compile-agent": { version: COMPILE_AGENT_PROMPT_VERSION, system: COMPILE_AGENT_SYSTEM_PROMPT },
  "draft-criteria": { version: DRAFT_CRITERIA_PROMPT_VERSION, system: DRAFT_CRITERIA_SYSTEM_PROMPT },
  "interview-turn": { version: INTERVIEW_PROMPT_VERSION, system: INTERVIEW_TURN_SYSTEM_PROMPT },
  "interview-assess": { version: INTERVIEW_PROMPT_VERSION, system: INTERVIEW_ASSESS_SYSTEM_PROMPT },
  assistant: { version: ASSISTANT_PROMPT_VERSION, system: ASSISTANT_SYSTEM_PROMPT },
};

export { INTERVIEW_PROMPT_VERSION };

export { COMPILE_AGENT_PROMPT_VERSION, DRAFT_CRITERIA_PROMPT_VERSION, EVALUATE_PROMPT_VERSION };

export const promptVersionFor = (task: TaskName) => PROMPTS[task].version;
