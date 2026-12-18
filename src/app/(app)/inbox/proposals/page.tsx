import { agentText } from "@/lib/agent-text";
import Link from "next/link";
import { connection } from "next/server";
import { AgentFormAction } from "@/components/agents/AgentFormAction";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusPill } from "@/components/ui/Status";
import { DISMISSAL_REASONS, listMyProposals } from "@/server/agents/inbox";
import { decideProposalAction } from "../actions";

export const instant = false;

const states = { OPEN: "Open", ACCEPTED: "Accepted", DISMISSED: "Dismissed" };
const kinds: Record<string, string> = { finding: "Finding", task_proposal: "Task proposal", reminder: "Reminder" };

export default async function InboxPage() {
  await connection();
  const { proposals, locale } = await listMyProposals();
  const tr = (text: string, values?: Record<string, string | number>) => agentText(locale, text, values);
  return (
    <div lang={locale}>
      <Link href="/inbox" className="mb-3 inline-flex min-h-9 items-center text-sm text-brand-strong hover:underline">← Messages</Link>
      <PageHeader title={tr("Agent proposals")} description={tr("Review the proposals addressed to you.")} />
      {proposals.length === 0 ? <p className="rounded-card border border-line p-6 text-muted">{tr("You don’t have any proposals yet.")}</p> :
        <ul className="space-y-4">
          {proposals.map((proposal) => (
            <li key={proposal.id} className="space-y-4 rounded-card border border-line bg-surface p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-sm text-muted">{tr(kinds[proposal.kind] ?? "Proposal")} · {proposal.agent.name} · {tr("Version {number}", { number: proposal.version.number })}</p>
                  <h2 className="mt-1 text-lg font-semibold">{proposal.title}</h2>
                </div>
                <StatusPill tone={proposal.state === "ACCEPTED" ? "success" : proposal.state === "OPEN" && proposal.severity === "attention" ? "warning" : "neutral"}>
                  {tr(states[proposal.state])}
                </StatusPill>
              </div>
              <p>{proposal.body}</p>
              <Link className="inline-block text-sm text-brand-strong underline underline-offset-4" href={`/inbox/${proposal.id}`}>{tr("View source record")}</Link>
              {proposal.state === "OPEN" && (
                <div className="flex flex-wrap items-start gap-x-6 gap-y-3">
                  <AgentFormAction locale={locale} action={decideProposalAction.bind(null, proposal.id, "ACCEPTED")}
                    label={tr("Accept")} pendingLabel={tr("Accepting…")} variant="primary" />
                  <details className="min-w-48">
                    <summary className="cursor-pointer px-2 py-2 text-sm font-medium">{tr("Dismiss proposal")}</summary>
                    <AgentFormAction locale={locale} action={decideProposalAction.bind(null, proposal.id, "DISMISSED")}
                      label={tr("Dismiss")} pendingLabel={tr("Dismissing…")} variant="destructive">
                      <label className="block text-sm font-medium" htmlFor={`reason-${proposal.id}`}>{tr("Dismissal reason")}</label>
                      <select id={`reason-${proposal.id}`} name="reason" required defaultValue="" className="block w-full rounded-control border border-line p-2">
                        <option value="" disabled>{tr("Choose a reason")}</option>
                        {DISMISSAL_REASONS.map((reason) => <option key={reason} value={reason}>{tr(reason)}</option>)}
                      </select>
                      <label className="block text-sm font-medium" htmlFor={`note-${proposal.id}`}>{tr("Note (optional)")}</label>
                      <textarea id={`note-${proposal.id}`} name="note" rows={2} maxLength={500} className="block w-full rounded-control border border-line p-2" />
                    </AgentFormAction>
                  </details>
                </div>
              )}
            </li>
          ))}
        </ul>}
    </div>
  );
}
