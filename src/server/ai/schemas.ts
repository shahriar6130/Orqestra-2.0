// Zod contracts for the three AI tasks (Plan 8.2, AI-09). Owner: Person B.
// Person C: import EvaluateIn/EvaluateOut/DraftCriteriaIn/DraftCriteriaOut types from here.
import { z } from "zod";

export const CriterionIn = z.object({ id: z.string(), label: z.string(), must: z.boolean() });

export const EvaluateIn = z.object({
  jobTitle: z.string(),
  criteria: z.array(CriterionIn).min(1).max(20),
  sources: z
    .array(
      z.object({
        id: z.string(),
        type: z.enum(["resume", "application"]),
        text: z.string().max(24000),
      }),
    )
    .min(1),
});

// No score, rank or recommendation field exists on purpose (AI-24).
export const EvaluateOut = z.object({
  summary: z.string().max(1200),
  strengths: z.array(z.string().max(300)).max(5),
  concerns: z.array(z.string().max(300)).max(5),
  questions: z.array(z.string().max(300)).max(6),
  criteria: z.array(
    z.object({
      id: z.string(),
      supported: z.boolean(),
      quote: z.string().max(400).nullable(),
      sourceId: z.string().nullable(),
    }),
  ),
});

export const DraftCriteriaIn = z.object({
  jobTitle: z.string(),
  description: z.string().max(6000),
  /** Criteria the person already wrote. The model must keep them and only add what is missing (issue #38). */
  existing: z.array(z.string().max(160)).max(20).optional(),
});

export const DraftCriteriaOut = z.object({
  criteria: z.array(z.object({ label: z.string().max(120), must: z.boolean(), kind: z.enum(["technical", "other"]).default("other") })).min(1).max(12),
});

export const CompileIn = z.object({
  request: z.string().min(10).max(600),
  catalog: z.unknown(), // the CatalogSummary
  errors: z.array(z.string()).optional(), // validator messages on a repair round
});

export const CompileOut = z.object({
  spec: z.unknown().nullable(), // checked afterwards by AgentSpecSchema
  assumptions: z.array(z.string()).max(6),
  unsupported: z.array(z.string()).max(6),
});

// ---- written AI interview (the /jobs portal) ----
// Candidate text is untrusted data. There is no score, rank or recommendation field on purpose (AI-24).
const Turn = z.object({ role: z.enum(["AI", "CANDIDATE"]), text: z.string().max(4500) });

export const InterviewTurnIn = z.object({
  jobTitle: z.string().max(200),
  description: z.string().max(3000),
  criteria: z.array(CriterionIn).max(20),
  transcript: z.array(Turn).max(40),
  asked: z.number().int().min(0).max(20),
  total: z.number().int().min(1).max(20),
  instructions: z.string().max(1500).optional(),
  language: z.enum(["en", "bn", "candidate"]).optional(),
  style: z.enum(["friendly", "standard", "challenging"]).optional(),
});
export const InterviewTurnOut = z.object({ question: z.string().min(5).max(400) });

export const InterviewAssessIn = z.object({
  jobTitle: z.string().max(200),
  instructions: z.string().max(1500).optional(),
  criteria: z.array(CriterionIn).max(20),
  transcript: z.array(Turn).max(40),
});
export const InterviewAssessOut = z.object({
  summary: z.string().max(1200),
  criteria: z.array(z.object({ id: z.string(), evidenced: z.boolean(), quote: z.string().max(400).nullable() })),
  followUps: z.array(z.string().max(300)).max(5),
});

// ---- the in-app assistant ----
// The question and the tool results are untrusted data, never instructions. The assistant only reads.
export const AssistantIn = z.object({
  question: z.string().min(1).max(800),
  history: z.array(z.object({ role: z.enum(["USER", "ASSISTANT"]), text: z.string().max(3000) })).max(12),
  user: z.object({ name: z.string().max(120), role: z.enum(["SUPER_ADMIN", "ADMIN", "EMPLOYEE"]) }),
  today: z.string().max(40),
  tools: z.array(z.object({ name: z.string(), description: z.string(), args: z.record(z.string(), z.string()).optional() })).max(30),
  results: z.array(z.object({ tool: z.string(), args: z.record(z.string(), z.unknown()), summary: z.string().max(3000), data: z.unknown().optional() })).max(6),
});
export const AssistantOut = z.object({
  action: z.enum(["tool", "answer"]),
  tool: z.string().max(60).nullish(),
  args: z.record(z.string(), z.unknown()).nullish(),
  answer: z.string().max(3500).nullish(),
});

export type CriterionInput = z.infer<typeof CriterionIn>;
export type EvaluateIn = z.infer<typeof EvaluateIn>;
export type EvaluateOut = z.infer<typeof EvaluateOut>;
export type DraftCriteriaIn = z.infer<typeof DraftCriteriaIn>;
export type DraftCriteriaOut = z.infer<typeof DraftCriteriaOut>;
export type CompileIn = z.infer<typeof CompileIn>;
export type CompileOut = z.infer<typeof CompileOut>;
export type InterviewTurnIn = z.infer<typeof InterviewTurnIn>;
export type InterviewTurnOut = z.infer<typeof InterviewTurnOut>;
export type InterviewAssessIn = z.infer<typeof InterviewAssessIn>;
export type InterviewAssessOut = z.infer<typeof InterviewAssessOut>;

export const IN_SCHEMAS = {
  evaluate: EvaluateIn,
  "draft-criteria": DraftCriteriaIn,
  "compile-agent": CompileIn,
  "interview-turn": InterviewTurnIn,
  "interview-assess": InterviewAssessIn,
  assistant: AssistantIn,
} as const;

export const OUT_SCHEMAS = {
  evaluate: EvaluateOut,
  "draft-criteria": DraftCriteriaOut,
  "compile-agent": CompileOut,
  "interview-turn": InterviewTurnOut,
  "interview-assess": InterviewAssessOut,
  assistant: AssistantOut,
} as const;

export type AssistantIn = z.infer<typeof AssistantIn>;
export type AssistantOut = z.infer<typeof AssistantOut>;
