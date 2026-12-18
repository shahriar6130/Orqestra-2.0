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

export type CriterionInput = z.infer<typeof CriterionIn>;
export type EvaluateIn = z.infer<typeof EvaluateIn>;
export type EvaluateOut = z.infer<typeof EvaluateOut>;
export type DraftCriteriaIn = z.infer<typeof DraftCriteriaIn>;
export type DraftCriteriaOut = z.infer<typeof DraftCriteriaOut>;
export type CompileIn = z.infer<typeof CompileIn>;
export type CompileOut = z.infer<typeof CompileOut>;

export const IN_SCHEMAS = {
  evaluate: EvaluateIn,
  "draft-criteria": DraftCriteriaIn,
  "compile-agent": CompileIn,
} as const;

export const OUT_SCHEMAS = {
  evaluate: EvaluateOut,
  "draft-criteria": DraftCriteriaOut,
  "compile-agent": CompileOut,
} as const;
