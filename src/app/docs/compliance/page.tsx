// Compliance mapping (FR-M11-07, PRD 11, Plan 9.6). Owner: Person C.
// A mapping for the team and pilot employers to confirm with counsel. It is not legal advice.
import type { Metadata } from "next";
import { DocSection, DocTable } from "../ui";

export const metadata: Metadata = { title: "Compliance · Orqestra" };

const LAST_REVIEWED = "11 Dec 2026";

export default function CompliancePage() {
  return (
    <article>
      <h1 className="text-[28px] font-semibold leading-9 text-ink">Compliance</h1>
      <p className="mt-1 text-muted">Last reviewed {LAST_REVIEWED}.</p>
      <p role="note" className="mt-6 rounded-control bg-tint px-4 py-3 text-[15px] text-ink">
        This page maps the product&apos;s controls to the rules that apply. It is not legal advice. Each pilot employer confirms it with their own counsel. The Bangladesh ordinance is new and commentary on it is mixed, so this page is reviewed again whenever it changes.
      </p>

      <DocSection title="How each rule is met">
        <DocTable
          caption="Compliance mapping"
          head={["Source", "What it asks", "How the product meets it", "Status"]}
          rows={[
            [
              "Bangladesh Personal Data Protection Ordinance 2025 (gazetted November 2025, amended February 2026)",
              "Lawful basis, data-subject rights, extra care for sensitive data such as health, religion and financial status, custodian duties",
              "Consent records with the notice version, export and anonymise routes, field minimisation, hosting in the region the deployer chooses",
              "Mapped. Counsel review before a pilot signs",
            ],
            ["EU GDPR", "Purpose limitation, access, erasure, rules on solely automated decisions", "The same controls. No decision about a person is automated", "Mapped"],
            [
              "EU AI Act",
              "Recruitment and worker management are high-risk uses: human oversight, logging, transparency, data governance",
              "People decide, every model call is logged, model card, evidence view with sources, bias test",
              "Mapped for a future EU customer",
            ],
            ["Bangladesh Labour Act", "Leave, hours and notice rules", "Policy and leave types are settings. No legal rule is hard-coded", "The employer confirms"],
          ]}
        />
      </DocSection>

      <DocSection title="Principles and the control that enforces each">
        <DocTable
          caption="Principles and controls"
          head={["Principle", "Control", "Evidence you can open"]}
          rows={[
            ["People decide", "A person makes hiring decisions, and agent proposals require a named person to accept or dismiss them", "Executor write-path test"],
            ["Judge the work, not the person", "Redaction, and no identity fields in any model request", "Contract test"],
            ["Show the basis", "Evidence statuses and quotes support review. Best evidence first orders applicants using evidence checks, AI interview assessments and human scorecards", "Hiring job page and evidence review"],
            ["Minimise", "The automation catalog excludes sensitive fields. Retention and anonymisation jobs", "Catalog test, settings page"],
            ["Be contestable", "Candidates can export or delete their data. Dismissal reasons are stored", "Export route, proposals table"],
            ["Be auditable", "Append-only event log, agent runs, AI call log, versions that never change", "Audit page"],
          ]}
        />
      </DocSection>

      <DocSection title="Hiring safeguards">
        <ul className="list-disc space-y-1 pl-5">
          <li>Criteria that mention age, gender, religion, marital status, nationality or photos are refused. This is a guard, not a legal filter or proof of fairness. Real-model bias evaluation remains outstanding.</li>
          <li>Whether someone works or worked abroad is never used as a signal. The bias test includes a pair where only the country of the last employer changes.</li>
          <li>Candidates see only their job title, their stage in plain words and the date of the last change. They never see evidence, scorecards, notes or scores.</li>
          <li>The consent notice says what is collected, why, how long it is kept (12 months by default) and how to ask for a copy or deletion, in English and Bangla.</li>
        </ul>
      </DocSection>

      <DocSection title="Known risks">
        <DocTable
          caption="Risks"
          head={["Risk", "Mitigation", "What is left"]}
          rows={[
            ["The model quotes text that is not in the document", "Verbatim check, status shown", "Low, and visible"],
            ["Reviewers over-trust a polished summary", "Show evidence and the basis for the applicant order; require a person to make decisions", "Human review remains necessary; pilot impact is not measured"],
            ["A manager writes a discriminating rule", "Sensitive fields are absent from the catalog. A second person approves", "Low"],
            ["A hosted model sees personal data", "Redaction. A local model is an option", "Medium until the provider is chosen"],
            ["Redaction misses an identity clue", "A redaction-off bias stress test can assess the gap", "Real-model testing remains outstanding; see the model card"],
          ]}
        />
      </DocSection>
    </article>
  );
}
