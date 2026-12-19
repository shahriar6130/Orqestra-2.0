import { agentText } from "@/lib/agent-text";
import Link from "next/link";
import { connection } from "next/server";
import { AgentFormAction } from "@/components/agents/AgentFormAction";
import { ApiKeyForm } from "@/components/agents/ApiKeyForm";
import { WebhookForm } from "@/components/agents/WebhookForm";
import { NoAccess } from "@/components/ui/NoAccess";
import { PageHeader } from "@/components/ui/PageHeader";
import { rolesFor } from "@/lib/roles";
import { API_SCOPES } from "@/server/agents/api-keys";
import { db } from "@/server/db";
import { EVENT_VERBS } from "@/server/events";
import { Forbidden, requireRole } from "@/server/guard";
import { disableWebhookAction, revokeApiKeyAction } from "./actions";

export const instant = false;

export default async function IntegrationsPage() {
  await connection();
  let locale = "en";
  try {
    locale = (await requireRole(...rolesFor("agents.integrations"))).locale;
  } catch (error) {
    if (error instanceof Forbidden) return <NoAccess />;
    throw error;
  }
  const tr = (text: string, values?: Record<string, string | number>) => agentText(locale, text, values);
  const [keys, webhooks] = await Promise.all([
    db.apiKey.findMany({
      orderBy: { createdAt: "desc" },
      select: { id: true, name: true, prefix: true, scopes: true, revokedAt: true },
    }),
    db.webhookEndpoint.findMany({
      orderBy: { createdAt: "desc" },
      select: { id: true, url: true, verbs: true, active: true, deliveries: {
        take: 10, orderBy: { createdAt: "desc" },
        select: { id: true, eventId: true, status: true, attempts: true, nextAttemptAt: true, deliveredAt: true },
      } },
    }),
  ]);
  return (
    <div lang={locale} className="space-y-6">
      <Link href="/agents" className="text-sm text-brand-strong underline underline-offset-4">{tr("Back to agents")}</Link>
      <PageHeader title={tr("Integrations")} />
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">{tr("API keys")}</h2>
        <ApiKeyForm locale={locale} scopes={API_SCOPES} />
        {keys.length === 0 ? <p className="text-muted">{tr("No API keys have been created.")}</p> :
          <ul className="divide-y divide-line rounded-card border border-line">
            {keys.map((key) => <li key={key.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div><h3 className="font-medium">{key.name}</h3>
                <p className="text-sm text-muted">{key.prefix}… · {key.scopes.join(", ")}</p>
              </div>
              {key.revokedAt ? <span className="text-sm text-muted">{tr("Revoked")}</span> :
                <AgentFormAction locale={locale} action={revokeApiKeyAction.bind(null, key.id)} label={tr("Revoke key")} pendingLabel={tr("Revoking…")} variant="destructive" />}
            </li>)}
          </ul>}
      </section>
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">{tr("Webhooks")}</h2>
        <p className="text-sm text-muted">{tr("Verify the X-Orqestra-Signature header using HMAC-SHA256 over the timestamp, a period, and the exact request body. Reject timestamps outside five minutes and use the event ID to detect repeat deliveries.")}</p>
        <WebhookForm locale={locale} verbs={EVENT_VERBS} />
        {webhooks.length === 0 ? <p className="text-muted">{tr("No webhook endpoints have been created.")}</p> :
          <ul className="divide-y divide-line rounded-card border border-line">
            {webhooks.map((hook) => <li key={hook.id} className="space-y-3 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div><h3 className="break-all font-medium">{hook.url}</h3>
                  <p className="text-sm text-muted">{hook.verbs.join(", ")}</p></div>
                {hook.active ? <AgentFormAction locale={locale} action={disableWebhookAction.bind(null, hook.id)} label={tr("Disable webhook")} pendingLabel={tr("Disabling…")} variant="destructive" /> :
                  <span className="text-sm text-muted">{tr("Disabled")}</span>}
              </div>
              {hook.deliveries.length > 0 && <ul aria-label={tr("Recent deliveries")} className="space-y-2">
                {hook.deliveries.map((delivery) => <li key={delivery.id} className="flex flex-wrap gap-3 text-sm">
                  <span className="font-mono text-xs text-muted">{delivery.eventId}</span>
                  <span>{tr(delivery.deliveredAt ? "Delivered" : !delivery.nextAttemptAt ? "Failed" : "Pending")}
                    {delivery.status ? ` · HTTP ${delivery.status}` : ""} · {tr("{count} attempts", { count: delivery.attempts })}
                  </span>
                </li>)}
              </ul>}
            </li>)}
          </ul>}
      </section>
    </div>
  );
}
