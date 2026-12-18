import { createHmac, randomBytes } from "node:crypto";
import { z } from "zod";
import { rolesFor } from "@/lib/roles";
import { db } from "@/server/db";
import { EVENT_VERBS } from "@/server/events";
import { requireRole } from "@/server/guard";
import { sendWebhook, webhookUrl } from "./webhook-network";

const DELAYS = [60, 5 * 60, 30 * 60, 2 * 3_600, 12 * 3_600] as const;
const Input = z.object({
  url: z.string().trim().max(2_000),
  verbs: z.array(z.enum(EVENT_VERBS)).min(1).max(EVENT_VERBS.length),
});

export class WebhookError extends Error {}

export function webhookSignature(secret: string, timestamp: number, body: string) {
  const hash = createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex");
  return `t=${timestamp},v1=${hash}`;
}

export function retryAt(now: Date, attempts: number) {
  const delay = DELAYS[attempts - 1];
  return delay ? new Date(now.getTime() + delay * 1_000) : null;
}

export async function createWebhook(input: unknown) {
  await requireRole(...rolesFor("agents.integrations"));
  const parsed = Input.safeParse(input);
  if (!parsed.success) throw new WebhookError("Enter a URL and choose at least one event.");
  let url: URL;
  try {
    url = webhookUrl(parsed.data.url);
  } catch {
    throw new WebhookError("Use a public HTTPS webhook URL without credentials or a fragment.");
  }
  const secret = randomBytes(32).toString("base64url");
  await db.webhookEndpoint.create({ data: { url: url.href, verbs: [...new Set(parsed.data.verbs)], secret } });
  return secret;
}

export async function disableWebhook(id: string) {
  await requireRole(...rolesFor("agents.integrations"));
  await db.webhookEndpoint.updateMany({ where: { id, active: true }, data: { active: false } });
}

/** Poll the committed event log so outbound work never runs in the source request. */
export async function deliverDueWebhooks(now = new Date(), send = sendWebhook) {
  await db.$executeRaw`
    INSERT INTO "WebhookDelivery" ("id", "endpointId", "eventId", "nextAttemptAt")
    SELECT md5(w.id || ':' || e.id), w.id, e.id, ${now}
    FROM "WebhookEndpoint" w
    JOIN "Event" e ON e.at >= w."createdAt" AND e.at <= ${now} AND e.verb = ANY (w.verbs)
    WHERE w.active AND NOT EXISTS (
      SELECT 1 FROM "WebhookDelivery" d WHERE d.id = md5(w.id || ':' || e.id)
    )
    ORDER BY e.at, e.id, w.id LIMIT 100
    ON CONFLICT ("id") DO NOTHING
  `;
  const queue = await db.webhookDelivery.findMany({
    where: { deliveredAt: null, nextAttemptAt: { lte: now }, endpoint: { active: true } },
    orderBy: [{ nextAttemptAt: "asc" }, { id: "asc" }],
    take: 10,
    include: { endpoint: { select: { url: true, secret: true } } },
  });
  await Promise.all(queue.map(async (delivery) => {
    const leasedUntil = new Date(now.getTime() + 30_000);
    const updated = await db.webhookDelivery.updateMany({
      where: { id: delivery.id, attempts: delivery.attempts, nextAttemptAt: delivery.nextAttemptAt, deliveredAt: null, endpoint: { active: true } },
      data: { nextAttemptAt: leasedUntil },
    });
    if (!updated.count) return;
    const event = await db.event.findUnique({
      where: { id: delivery.eventId },
      select: { id: true, at: true, verb: true, actorId: true, subjectType: true, subjectId: true },
    });
    let status = 0;
    if (event) {
      const body = JSON.stringify(event);
      try {
        status = await send(delivery.endpoint.url, body, {
          "Content-Type": "application/json",
          "X-Orqestra-Signature": webhookSignature(delivery.endpoint.secret, Math.floor(now.getTime() / 1_000), body),
        });
      } catch {
        // Network errors follow the same retry schedule as unsuccessful responses.
      }
    }
    const delivered = status >= 200 && status < 300;
    const attempts = delivery.attempts + 1;
    await db.webhookDelivery.updateMany({
      where: { id: delivery.id, attempts: delivery.attempts, nextAttemptAt: leasedUntil },
      data: { attempts, status, deliveredAt: delivered ? now : null, nextAttemptAt: delivered || !event ? null : retryAt(now, attempts) },
    });
  }));
}
