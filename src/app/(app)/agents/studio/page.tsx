import { agentText } from "@/lib/agent-text";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, FlaskConical } from "lucide-react";
import { NoAccess } from "@/components/ui/NoAccess";
import { AgentStudio } from "@/components/agents/AgentStudio";
import { rolesFor } from "@/lib/roles";
import { COMPILE_EXAMPLES } from "@/server/ai/providers/fixtures";
import { db } from "@/server/db";
import { activeAiProvider } from "@/server/ai/client";
import { Forbidden, requireRole } from "@/server/guard";

export const instant = false;

export default async function StudioPage({ searchParams }: { searchParams: Promise<{ agent?: string }> }) {
  await connection();
  let locale = "en";
  try {
    locale = (await requireRole(...rolesFor("agents.manage"))).locale;
  } catch (error) {
    if (error instanceof Forbidden) return <NoAccess />;
    throw error;
  }
  const tr = (text: string, values?: Record<string, string | number>) => agentText(locale, text, values);
  const { agent } = await searchParams;
  const existing = agent ? await db.agentDefinition.findUnique({
    where: { id: agent },
    select: { id: true, builtin: true, versions: { orderBy: { number: "desc" }, take: 1, select: { request: true } } },
  }) : null;
  if (agent && (!existing || existing.builtin)) notFound();
  return (
    <div lang={locale} className="mx-auto w-full max-w-[1120px] text-ink">
      <Link href="/agents" className="inline-flex items-center gap-2 text-sm text-muted hover:text-brand-strong"><ArrowLeft size={15} />{tr("Agents")}</Link>
      <header className="mb-6 mt-3 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[30px] font-semibold leading-tight tracking-tight">{tr("Agent Studio")}</h1>
        {(await activeAiProvider()) === "mock" && <p role="status" className="flex items-center gap-2 text-sm text-muted"><FlaskConical size={15} />{tr("Demo mode · No live AI")}</p>}
      </header>
      <AgentStudio locale={locale} examples={COMPILE_EXAMPLES.map(({ request }) => request)} agentId={existing?.id} initialRequest={existing?.versions[0]?.request} />
    </div>
  );
}