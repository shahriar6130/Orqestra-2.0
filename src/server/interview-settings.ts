// What a Super Admin allows in the AI interview: the interview as a whole, answering by voice, answering by typing,
// and the interviewer reading each question aloud. Kept with the other settings (storage folder, or the database on Vercel).
import { z } from "zod";
import { primeSettings, readSetting, writeSetting } from "@/server/blobstore";

const NAME = ".interview-settings.json";

export const InterviewSettingsSchema = z.object({
  /** Off: nobody is invited to an AI interview and the interview page says it is switched off. */
  enabled: z.boolean().default(true),
  /** Candidates may answer by speaking (the browser's own microphone and Whisper). */
  voice: z.boolean().default(true),
  /** Candidates may type their answers. */
  typing: z.boolean().default(true),
  /** In voice mode the interviewer speaks each question (Piper, or the browser's voice). */
  readAloud: z.boolean().default(true),
}).refine((s) => !s.enabled || s.voice || s.typing, { message: "Allow at least one way to answer: voice or typing.", path: ["typing"] });

export type InterviewSettings = z.infer<typeof InterviewSettingsSchema>;
export const DEFAULT_INTERVIEW_SETTINGS: InterviewSettings = { enabled: true, voice: true, typing: true, readAloud: true };

/** The saved choices; anything missing or damaged means "everything allowed". */
export async function getInterviewSettings(): Promise<InterviewSettings> {
  await primeSettings();
  try {
    const parsed = InterviewSettingsSchema.safeParse({ ...DEFAULT_INTERVIEW_SETTINGS, ...(JSON.parse(readSetting(NAME) ?? "{}") as object) });
    return parsed.success ? parsed.data : DEFAULT_INTERVIEW_SETTINGS;
  } catch { return DEFAULT_INTERVIEW_SETTINGS; }
}

export async function saveInterviewSettings(next: unknown): Promise<InterviewSettings> {
  const v = InterviewSettingsSchema.parse(next);
  await writeSetting(NAME, JSON.stringify(v));
  return v;
}
