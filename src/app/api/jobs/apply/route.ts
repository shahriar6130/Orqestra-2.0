import { refuseBigBody } from "@/server/request-guards";
import { connection } from "next/server";
import { db } from "@/server/db";
import { isWebsiteActive } from "@/server/org/website";
import { inviteToInterview } from "@/server/hiring/ai-interview";
import { getCandidate } from "@/server/hiring/candidate-auth";
import { MAX_UPLOAD_BYTES } from "@/server/hiring/intake";
import { submitJobsApplication } from "@/server/hiring/careers";

// A signed-in /jobs candidate applies. Name and email come from the account; the rest is the same intake as /careers.
const json = (body: unknown, status: number, headers?: Record<string, string>) => Response.json(body, { status, headers });
const ip = (req: Request) => (req.headers.get("x-forwarded-for")?.split(",")[0] ?? req.headers.get("x-real-ip") ?? "local").trim() || "local";

export async function POST(req: Request) {
  await connection();
  if (!(await isWebsiteActive())) return json({ ok: false, error: "The jobs website is closed for now." }, 503);
  const me = await getCandidate();
  if (!me) return json({ ok: false, error: "Sign in to apply." }, 401);
  if (refuseBigBody(req.headers, MAX_UPLOAD_BYTES + 512 * 1024)) return json({ ok: false, error: "The file is larger than 5 MB. Attach a smaller file." }, 413);
  let form: FormData;
  try { form = await req.formData(); } catch { return json({ ok: false, error: "We could not save this application. Please try again." }, 400); }
  const str = (k: string) => (typeof form.get(k) === "string" ? (form.get(k) as string) : undefined);
  const file = form.get("resume");
  const upload = file instanceof File ? file : null;
  const jobId = str("jobId");
  try {
    const result = await submitJobsApplication({
      fields: { jobId, name: me.name, email: me.email, phone: str("phone"), note: str("note"), consent: str("consent") === "on" || str("consent") === "true" },
      honeypot: str("website"),
      file: upload ? { name: upload.name, type: upload.type, size: upload.size, bytes: async () => new Uint8Array(await upload.arrayBuffer()) } : null,
      ip: ip(req),
    }, "en");
    if (!result.ok) return json({ ok: false, error: result.error }, result.retryAfterMs ? 429 : 400, result.retryAfterMs ? { "retry-after": String(Math.ceil(result.retryAfterMs / 1000)) } : undefined);
    // New or repeat, the person gets (at most) one interview invitation for this application.
    const app = jobId ? await db.application.findFirst({ where: { jobId, candidateId: me.id }, select: { id: true } }) : null;
    if (app) await inviteToInterview(app.id);
    return json({ ok: true }, 201);
  } catch (e) {
    console.error("jobs apply failed", e instanceof Error ? e.name : "unknown");
    return json({ ok: false, error: "We could not save this application. Please try again." }, 500);
  }
}
