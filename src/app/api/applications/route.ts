import { refuseBigBody } from "@/server/request-guards";
import { Forbidden } from "@/server/guard";
import { MAX_UPLOAD_BYTES, MSG } from "@/server/hiring/intake";
import { submitApplication } from "@/server/hiring/intake-server";
import { requestIp } from "@/server/throttle";

// Multipart intake for the admin application form (FR-M9-04..06). A route handler, not a server action,
// because the server-action body limit (4 MB) is below the 5 MB file limit.
// Multipart overhead is small; anything far above the file limit is refused before the body is read.
const BODY_CEILING = MAX_UPLOAD_BYTES + 512 * 1024;

const json = (body: unknown, status: number, headers?: Record<string, string>) =>
  Response.json(body, { status, headers });

export async function POST(req: Request) {
  try {
    if (refuseBigBody(req.headers, BODY_CEILING)) return json({ ok: false, error: MSG.tooBig }, 413);

    let form: FormData;
    try {
      form = await req.formData();
    } catch {
      return json({ ok: false, error: MSG.generic }, 400);
    }

    const str = (k: string) => {
      const v = form.get(k);
      return typeof v === "string" ? v : undefined;
    };
    const file = form.get("resume");
    const upload = file instanceof File ? file : null;

    const result = await submitApplication({
      fields: {
        jobId: str("jobId"),
        name: str("name"),
        email: str("email"),
        phone: str("phone"),
        note: str("note"),
        consent: str("consent") === "on" || str("consent") === "true",
        source: "admin form",
      },
      honeypot: str("website"),
      file: upload ? { name: upload.name, type: upload.type, size: upload.size, bytes: async () => new Uint8Array(await upload.arrayBuffer()) } : null,
      ip: requestIp(req.headers) ?? "local",
    });

    if (!result.ok) {
      const headers = result.retryAfterMs ? { "retry-after": String(Math.ceil(result.retryAfterMs / 1000)) } : undefined;
      return json(result, result.retryAfterMs ? 429 : 400, headers);
    }
    return json(result, result.duplicate ? 200 : 201);
  } catch (e) {
    if (e instanceof Forbidden) return json({ ok: false, error: "You do not have access to add applications." }, 403);
    // Never a stack trace to the caller.
    console.error("applications POST failed", e instanceof Error ? e.name : "unknown");
    return json({ ok: false, error: MSG.generic }, 500);
  }
}
