import { WorkflowMap } from "@/components/agents/WorkflowMap";
import { workflowSteps } from "@/server/agents/render-spec";
import { agentText } from "@/lib/agent-text";
import Link from "next/link";
import { connection } from "next/server";
import { AlertTriangle, Bot, CheckCircle2, Plus, XCircle } from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import { NoAccess } from "@/components/ui/NoAccess";
import { StatusPill } from "@/components/ui/Status";
import { AgentFormAction } from "@/components/agents/AgentFormAction";
import { rolesFor } from "@/lib/roles";
import { db } from "@/server/db";
import { Forbidden, requireRole } from "@/server/guard";
import { getPolicy } from "@/server/hr/policy";
import { readVersionDetails } from "@/server/agents/versions";
import { changeAgentPause } from "./actions";

const labels = { DRAFT: "Draft", PUBLISHED: "Published", PAUSED: "Paused", RETIRED: "Retired" };
const PAGE_SIZE = 6;
export const instant = false;

export default async function AgentsPage({ searchParams }: { searchParams: Promise<{ page?: string | string[] }> }) {
  await connection();
  let locale = "en";
  try {
    locale = (await requireRole(...rolesFor("agents.manage"))).locale;
  } catch (error) {
    if (error instanceof Forbidden) return <NoAccess />;
    throw error;
  }
  const tr = (text: string, values?: Record<string, string | number>) => agentText(locale, text, values);
  const [agents, counts, policy, published, departments] = await Promise.all([
    db.agentDefinition.findMany({
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      include: {
        runs: { where: { dryRun: false }, orderBy: { startedAt: "desc" }, take: 1 },
        versions: { orderBy: { number: "desc" }, take: 1 },
      },
    }),
    db.agentProposal.groupBy({ by: ["agentId", "state"], where: { state: { in: ["ACCEPTED", "DISMISSED"] } }, _count: true }),
    getPolicy(),
    db.agentVersion.findMany({
      where: { publishedAt: { not: null }, agent: { status: { in: ["PUBLISHED", "PAUSED"] } } },
      distinct: ["agentId"], orderBy: { number: "desc" },
      select: { id: true, agentId: true, number: true, spec: true, publishedAt: true },
    }),
    db.department.findMany({ select: { id: true, name: true } }),
  ]);
  const rawPage = (await searchParams).page;
  const requestedPage = typeof rawPage === "string" && /^\d{1,6}$/.test(rawPage) ? Number(rawPage) : 1;
  const pages = Math.max(1, Math.ceil(agents.length / PAGE_SIZE));
  const page = Math.max(1, Math.min(requestedPage, pages));
  const pageAgents = agents.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const byAgent = new Map(counts.map((count) => [`${count.agentId}:${count.state}`, count._count]));
  const date = new Intl.DateTimeFormat(locale === "bn" ? "bn-BD" : "en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: policy.timezone });
  const current = new Map(published.map(v => [v.agentId, v]));
  const names = new Map(departments.map(d => [d.id, d.name]));
  const workflows = pageAgents.flatMap(agent => {
    const latest = agent.versions[0];
    const active = current.get(agent.id);
    const versions = active && active.id !== latest?.id ? [active, latest] : [latest];
    return versions.filter(Boolean).map(version => {
      const steps = workflowSteps(version.spec, locale, policy.timezone);
      const run = agent.runs[0];
      const state = version.publishedAt ? labels[agent.status] : "Draft";
      return {
        id: version.id, label: `${agent.name} · v${version.number} · ${tr(state)}`,
        steps: steps && { ...steps, departments: steps.departments.map(id => names.get(id) ?? id) },
        run: run?.versionId === version.id ? `${date.format(run.startedAt)} · ${tr(run.status)} · ${tr("Matched")}: ${run.matched} · ${tr("Created")}: ${run.created}` : null,
      };
    });
  });
  const live = agents.filter((a) => a.status === "PUBLISHED").length;
  const accepted = counts.filter((c) => c.state === "ACCEPTED").reduce((n, c) => n + c._count, 0);
  const dismissed = counts.filter((c) => c.state === "DISMISSED").reduce((n, c) => n + c._count, 0);
  const failing = agents.filter((a) => a.runs[0]?.status === "FAILED").length;
  const tiles = [
    { label: tr("Published"), value: live, icon: <Bot size={16} /> },
    { label: tr("Accepted"), value: accepted, icon: <CheckCircle2 size={16} /> },
    { label: tr("Dismissed"), value: dismissed, icon: <XCircle size={16} /> },
    { label: tr("Failed"), value: failing, icon: <AlertTriangle size={16} />, warn: failing > 0 },
  ];
  const links = [["/reports/impact", "Impact report"], ["/agents/import", "CSV import"], ["/agents/integrations", "Integrations"]] as const;
  return (
    <div lang={locale} className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <PageHeader title={tr("Agents")} />
        <Link href="/agents/studio" className="inline-flex h-11 items-center gap-2 rounded-control bg-action px-4 font-medium text-on-action hover:bg-action-hover">
          <Plus size={16} aria-hidden /> {tr("Create agent")}
        </Link>
      </div>
      <nav aria-label={tr("Agents")} className="flex flex-wrap gap-2">
        <span aria-current="page" className="rounded-control border border-brand-strong bg-brand-strong px-4 py-1.5 text-sm text-white">{tr("Agents")}</span>
        {links.map(([href, label]) => <Link key={href} href={href} data-nav-swap className="rounded-control border border-line px-4 py-1.5 text-sm text-ink">{tr(label)}</Link>)}
      </nav>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-3">
        {tiles.map((t) => (
          <div key={t.label} className="rounded-card border border-line bg-surface p-4">
            <p className="flex items-center gap-2 text-[13px] text-muted"><span className="text-brand-strong" aria-hidden>{t.icon}</span>{t.label}</p>
            <p className={`mt-1 text-[28px] font-semibold leading-8 tabular-nums ${t.warn ? "text-danger" : "text-ink"}`}>{t.value}</p>
          </div>
        ))}
      </div>
      {workflows.length > 0 && <WorkflowMap workflows={workflows} locale={locale} />}
      {agents.length === 0 ? (
        <p className="rounded-card border border-line bg-surface p-6 text-muted">{tr("Create your first agent to start reviewing proposals.")}</p>
      ) : (
        <ul aria-label={tr("Agents")} className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {pageAgents.map((agent) => {
            const latest = agent.versions[0];
            const lastRun = agent.runs[0];
            const review = latest && !latest.publishedAt && readVersionDetails(latest.assumptions, agent.authorId);
            const paused = agent.status === "PAUSED";
            return (
              <li key={agent.id} className="flex flex-col gap-3 rounded-card border border-line bg-surface p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="break-words text-[17px] font-semibold text-ink">{agent.name}</h2>
                    {agent.builtin && <p className="text-xs text-muted">{tr("Built in")}</p>}
                  </div>
                  <StatusPill tone={agent.status === "PUBLISHED" ? "success" : paused ? "warning" : "neutral"}>
                    {review && review.reviewState === "in_review" && agent.status === "DRAFT" ? tr("In review") : tr(labels[agent.status])}
                  </StatusPill>
                </div>
                <p className="text-sm text-muted">
                  {tr("Last run")}: {lastRun ? date.format(lastRun.startedAt) : tr("Never")}
                </p>
                {lastRun?.status === "FAILED" && <p className="text-sm text-danger">{tr("Failed")}. {tr(lastRun.error ?? "Run failed.")}</p>}
                <dl className="flex gap-6 text-sm">
                  <div><dt className="text-muted">{tr("Accepted")}</dt><dd className="text-[20px] font-semibold tabular-nums text-ink">{byAgent.get(`${agent.id}:ACCEPTED`) ?? 0}</dd></div>
                  <div><dt className="text-muted">{tr("Dismissed")}</dt><dd className="text-[20px] font-semibold tabular-nums text-ink">{byAgent.get(`${agent.id}:DISMISSED`) ?? 0}</dd></div>
                </dl>
                <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line pt-3">
                  {latest && (
                    <Link href={`/agents/review/${latest.id}`} className="text-brand-strong underline underline-offset-4">
                      {review && review.reviewState === "in_review" ? tr("Review version") : tr("View version")}
                    </Link>
                  )}
                  {(paused || agent.status === "PUBLISHED") && (
                    <AgentFormAction locale={locale}
                      action={changeAgentPause.bind(null, agent.id, !paused)}
                      label={tr(paused ? "Resume" : "Pause")}
                      pendingLabel={tr(paused ? "Resuming…" : "Pausing…")}
                    />
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {pages > 1 && <nav aria-label={tr("Agent pages")} className="flex flex-wrap items-center gap-4 text-sm">
        {page > 1 && <Link className="text-brand-strong underline underline-offset-4" href={`/agents?page=${page - 1}`}>{tr("Previous")}</Link>}
        <span>{tr("Page {page} of {pages}", { page, pages })}</span>
        {page < pages && <Link className="text-brand-strong underline underline-offset-4" href={`/agents?page=${page + 1}`}>{tr("Next page")}</Link>}
      </nav>}
    </div>
  );
}
