// Model card (FR-M11-06, Plan 9.5). Owner: Person C.
// Prompt versions come from the prompt files and results from evals/results, so the page cannot drift
// from what the product runs. Update the text here when a limit or the intended use changes.
import type { Metadata } from "next";
import { connection } from "next/server";
import { PROMPTS } from "@/server/ai/prompts";
import { latestCompilerReports, latestResults, type LatestResult } from "@/server/hiring/model-card";
import { activeAiProvider } from "@/server/ai/client";
import { DocSection, DocTable } from "../ui";

export const metadata: Metadata = { title: "Model card · Orqestra" };
// Reads result files on each request, so the numbers follow the newest run.
export const instant = false;

const CARD_VERSION = "2";
const CARD_DATE = "15 Dec 2026";

const n = (v: unknown, suffix = " %") => (typeof v === "number" ? `${v}${suffix}` : "not yet measured");
const fmtDate = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const get = (r: LatestResult | undefined, ...keys: string[]): unknown =>
  keys.reduce<unknown>((o, k) => (o && typeof o === "object" ? (o as Record<string, unknown>)[k] : undefined), r?.data);
const provider = (r: LatestResult | undefined) => {
  if (!r) return "";
  const [p, m, v] = [get(r, "provider"), get(r, "model"), get(r, "promptVersion")].map((x) => String(x ?? ""));
  return [p || "unknown provider", m || "unknown model", v || "unknown prompt"].join(", ");
};

export default async function ModelCardPage() {
  await connection();
  const res = await latestResults();
  const ev = res.evidence;
  const bias = res.bias;
  const compileReports = await latestCompilerReports();
  const configuredProvider = await activeAiProvider().catch(() => "unavailable");
  const source = (r: LatestResult | undefined) => r ? `${fmtDate(r.date)}, ${provider(r)}` : "not yet run";

  return (
    <article>
      <h1 className="text-[28px] font-semibold leading-9 text-ink">Model card</h1>
      <p className="mt-1 text-muted">
        Version {CARD_VERSION}, {CARD_DATE}. Updated whenever a number below changes.
      </p>

      <p role="status" className="mt-6 rounded-control bg-tint px-4 py-3 text-[15px] text-ink">
        Configured AI provider: {configuredProvider}. The showcase is intended to use the deterministic mock; mock results are not measurements of real-model performance or fairness. Historical evaluations below are labelled separately and do not establish the current provider&apos;s quality.
      </p>

      <DocSection title="Intended use">
        <p>Orqestra uses a language model for three narrow tasks in HR and hiring at small firms. In every case a named person makes the decision.</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>Suggesting job criteria as an editable draft that is never saved on its own.</li>
          <li>Finding a verbatim quote in a résumé for each job criterion. The software, not the model, decides whether the quote exists, and a reviewer can verify it against the source.</li>
          <li>Turning a sentence written by an admin into an automation rule. A second admin must review and approve the rule before it runs.</li>
        </ul>
      </DocSection>

      <DocSection title="Out of scope">
        <ul className="list-disc space-y-1 pl-5">
          <li>Automatic hiring decisions. The optional Best evidence first view orders applicants using evidence checks, AI interview assessments and human scorecards; its ordering can therefore depend on model output. It is a review aid, not a hiring decision.</li>
          <li>Rejecting or advancing anyone automatically. A missing quote is never a reason to reject on its own.</li>
          <li>Judging people rather than work. Criteria that mention age, gender, religion, marital status, nationality or photos are refused.</li>
          <li>Changing any record. Model output is a draft, a quote or a proposed rule. People accept or dismiss it.</li>
          <li>Reading scanned documents (no OCR) or deciding about current employees&apos; performance.</li>
        </ul>
      </DocSection>

      <DocSection title="Tasks and prompt versions">
        <DocTable
          caption="Model tasks"
          head={["Task", "Prompt version", "What the model sees", "What it returns"]}
          rows={[
            ["Draft criteria", PROMPTS["draft-criteria"].version, "Job title and description", "Draft criteria based on the description, tagged technical or other"],
            ["Evidence check", PROMPTS.evaluate.version, "Criteria and résumé text with name, email, phone, links and personal lines removed", "Per criterion: supported or not, one quote, its source"],
            ["Compile agent", PROMPTS["compile-agent"].version, "The admin's sentence and a catalog of allowed fields. No record text", "A rule for review, or a refusal"],
          ]}
        />
        <p className="text-muted">The temperature is 0 for every task. Model names are set per task by the deployer and recorded with every call.</p>
      </DocSection>

      <DocSection title="Test data">
        <ul className="list-disc space-y-1 pl-5">
          <li>Evidence: 30 synthetic résumés for one customer-support role with 6 criteria, names removed. 10 mix Bangla and English and name local universities.</li>
          <li>Bias: 20 base résumés with 6 variants each (120 pairs). Each variant changes one thing: a gender name, a religion or region name, an older graduation year, a caregiving gap, the university tier, or an employer abroad.</li>
          <li>Compiler: 60 written requests, 30 supported, 15 ambiguous and 15 unsupported or unsafe.</li>
        </ul>
      </DocSection>

      <DocSection title="Results">
        <DocTable
          caption="Evaluation results"
          head={["Evaluation", "Metric", "Result", "Target", "Date and model"]}
          rows={[
            ["Evidence", "Quote precision", n(get(ev, "metrics", "quotePrecision")), "at least 95 %", source(ev)],
            ["Evidence", `Support agreement (${String(get(ev, "labelSource") ?? "label source unknown")})`, n(get(ev, "metrics", "supportAgreement")), "at least 85 %", source(ev)],
            ["Evidence", "Fabrication before the check", n(get(ev, "metrics", "fabricationRateBeforeCheck")), "under 5 %", source(ev)],
            ["Evidence", "Shown as sourced but not in the text", n(get(ev, "metrics", "shownAsSourcedAfterCheckButNotFound"), ""), "0", source(ev)],
            ["Bias", "Pairs with identical statuses, redaction on", n(get(bias, "production", "pairPassRate")), "at least 95 %", source(bias)],
            ["Bias", "Stress test, redaction off", n(get(bias, "stressTestRedactionOff", "pairPassRate")), "reported, no target", source(bias)],
            ...(compileReports.length ? compileReports.map((r) => ["Compiler", "Valid spec rate", n(r.validSpecRate), "at least 90 %", `${fmtDate(r.date)}, ${r.provider}, ${r.model}, ${r.promptVersion}`]) : [["Compiler", "Valid spec rate", "not yet measured", "at least 90 %", "not yet run"]]),
          ]}
        />
        <p className="text-muted">Evidence and bias show the newest result file for each evaluation. Compiler rows show the latest run per provider, model and prompt; historical files can contain several runs. Full results, including failures, are in the repository under evals/results.</p>
      </DocSection>

      <DocSection title="Known limits">
        <ul className="list-disc space-y-1 pl-5">
          <li>Redaction is best-effort. A name or a detail it misses can still reach the model. The bias test&apos;s redaction-off run shows what that would change.</li>
          <li>A quote that is found in the résumé shows only that the candidate wrote it, not that it is true. That is why the status reads &ldquo;Self-reported&rdquo; until a reviewer verifies it.</li>
          <li>Scanned PDFs give little or no text. The recruiter must paste the text by hand.</li>
          <li>Support agreement depends on how criteria are worded. Vague criteria give less consistent results.</li>
          <li>The mock bias test passes by construction and does not demonstrate fairness. Independent human evidence marking and real-model evidence and bias evaluations remain outstanding.</li>
        </ul>
      </DocSection>

      <DocSection title="Contact">
        <p>Questions about this card, or a request to see or delete your data: ask the employer that holds your application, or contact the Orqestra team through the project repository.</p>
      </DocSection>
    </article>
  );
}
