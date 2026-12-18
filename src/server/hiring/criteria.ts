// Job criteria and the protected-term guard (FR-M9-02, FR-M9-03). Pure code, safe to import in the browser.
import { z } from "zod";

// Issue #38: no forced minimum of 4. A job needs at least one criterion; the list is as long as the job needs.
export const MIN_CRITERIA = 1;
export const MAX_CRITERIA = 20;
export const CRITERION_KINDS = ["technical", "other"] as const;
export type CriterionKind = (typeof CRITERION_KINDS)[number];
export const MAX_LABEL = 160;

export type Criterion = { id: string; label: string; must: boolean; kind?: CriterionKind };

// Criteria describe work, not people. English terms match as whole words (a trailing "s" is allowed),
// so "manager" and "message" do not trip "age" or "sex". Bangla terms match as substrings.
const EN_TERMS = [
  "age", "aged", "ageing", "aging", "young", "younger", "youthful", "years old", "date of birth", "birthday",
  "gender", "male", "female", "sex", "sexual", "pregnant", "pregnancy",
  "religion", "religious", "muslim", "hindu", "christian", "buddhist",
  "marital", "married", "unmarried", "divorced", "widowed", "spouse",
  "nationality", "national origin", "ethnicity", "ethnic", "caste", "citizenship",
  "photo", "photograph", "disability",
];
const BN_TERMS = ["বয়স", "লিঙ্গ", "ধর্ম", "বৈবাহিক", "বিবাহিত", "জাতীয়তা", "জাতি", "ছবি", "ফটো"];

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const EN_RE = new RegExp(`(?<![a-z])(?:${EN_TERMS.map(escape).join("|")})s?(?![a-z])`, "gi");

/** Protected terms found in a label, lower-cased and de-duplicated. Empty means the label is fine. */
export function findProtectedTerms(label: string): string[] {
  const found = new Set<string>();
  for (const m of label.matchAll(EN_RE)) found.add(m[0].toLowerCase());
  for (const t of BN_TERMS) if (label.includes(t)) found.add(t);
  return [...found];
}

export function protectedWarning(label: string): string | null {
  const terms = findProtectedTerms(label);
  if (terms.length === 0) return null;
  return `"${terms.join('", "')}" describes a person, not the work. Describe the skill or task instead.`;
}

export const criterionSchema = z.object({
  id: z.string().trim().max(40).optional(),
  label: z.string().trim().min(1, "Every criterion needs a label.").max(MAX_LABEL, `Keep each criterion under ${MAX_LABEL} characters.`),
  must: z.boolean(),
  kind: z.enum(CRITERION_KINDS).default("other"),
});

export type CriteriaResult = { ok: true; criteria: Criterion[] } | { ok: false; error: string };

/** Validates and normalises a criteria list: 1 to 20 items, no protected terms, unique ids (c1, c2, ...). */
export function validateCriteria(input: unknown): CriteriaResult {
  if (!Array.isArray(input)) return { ok: false, error: "Criteria must be a list." };
  if (input.length < MIN_CRITERIA || input.length > MAX_CRITERIA) {
    return { ok: false, error: input.length < MIN_CRITERIA ? "Add at least one criterion." : `Use at most ${MAX_CRITERIA} criteria. You have ${input.length}.` };
  }
  const parsed = z.array(criterionSchema).safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Criteria are not valid." };

  const seen = new Set<string>();
  const labels = new Set<string>();
  const out: Criterion[] = [];
  for (const [i, c] of parsed.data.entries()) {
    const warning = protectedWarning(c.label);
    if (warning) return { ok: false, error: `Criterion ${i + 1}: ${warning}` };
    const key = c.label.toLowerCase();
    if (labels.has(key)) return { ok: false, error: `Criterion ${i + 1} repeats an earlier one.` };
    labels.add(key);
    let id = c.id && !seen.has(c.id) ? c.id : `c${i + 1}`;
    while (seen.has(id)) id = `${id}x`;
    seen.add(id);
    out.push({ id, label: c.label, must: c.must, kind: c.kind });
  }
  return { ok: true, criteria: out };
}
