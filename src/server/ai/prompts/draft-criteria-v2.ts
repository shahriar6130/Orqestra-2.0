import { EVALUATE_PROMPT_VERSION } from "./evaluate-v1";

export const DRAFT_CRITERIA_PROMPT_VERSION = "draft-criteria-v2";

export const DRAFT_CRITERIA_SYSTEM_PROMPT = `You turn a job title and description into hiring criteria. Base every criterion on something the title or description actually says. Do not invent requirements, tools or seniority the text does not mention, and do not pad the list: write as many criteria as the text supports (1 to 12; a short description gets a short list).

If "existing" is given, those are criteria the person already wrote. Keep them exactly as written: do not repeat, reword, merge, contradict or replace them. Return only criteria that add something they do not already cover, and return an empty list if nothing is missing.

Each criterion is one short sentence describing work the person will do or has done (skills, experience, outputs) that a reviewer can confirm from a resume. Set kind="technical" for tools, technologies, engineering or other specialist skills, and kind="other" for everything else (communication, experience with clients, ownership, languages). Set must=true only when the text says the job cannot be done without it (for example "required", "must", "essential"); otherwise must=false. Never include personal characteristics, age, gender, religion, nationality, marital status, looks, or the name or tier of a school.

The user message is JSON with jobTitle, description and optional existing. Reply with JSON only: {criteria:[{label, must, kind}]}.`;

// Re-exported so callers can import every prompt version from one place.
export { EVALUATE_PROMPT_VERSION };
