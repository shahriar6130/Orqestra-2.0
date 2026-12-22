import { refuseBigBody } from "@/server/request-guards";
import { MAX_UPLOAD_BYTES } from "@/server/hiring/intake";
import { localeOf, publicError, submitPublicApplication } from "@/server/hiring/careers";
import { t } from "@/lib/i18n";
import { isWebsiteActive } from "@/server/org/website";

// Public application form (M13, FR-M13-02). No sign-in. Multipart, so a route handler, not a server action
// (the server-action body limit is below the 5 MB file limit). Same checks as the admin form.
const BODY_CEILING = MAX_UPLOAD_BYTES + 512 * 1024;

const json = (body: unknown, status: number, headers?: Record<string, string>) => Response.json(body, { status, headers });

function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  return (fwd?.split(",")[0] ?? req.headers.get("x-real-ip") ?? "local").trim() || "local";
}

export async function POST(req: Request) {
  const urlLang = localeOf(new URL(req.url).searchParams.get("lang"));
  try {
    if (!(await isWebsiteActive())) return json({ ok: false, error: t("careers.err.closed", urlLang) }, 503);
    if (refuseBigBody(req.headers, BODY_CEILING)) return json({ ok: false, error: t("careers.err.tooBig", urlLang) }, 413);

    let form: FormData;
    try {
      form = await req.formData();
    } catch {
      return json({ ok: false, error: t("careers.err.generic", urlLang) }, 400);
    }
    const str = (k: string) => {
      const v = form.get(k);
      return typeof v === "string" ? v : undefined;
    };
    const lang = localeOf(str("lang") ?? urlLang);
    const file = form.get("resume");
    const upload = file instanceof File ? file : null;

    const result = await submitPublicApplication(
      {
        fields: {
          jobId: str("jobId"),
          name: str("name"),
          email: str("email"),
          phone: str("phone"),
          note: str("note"),
          consent: str("consent") === "on" || str("consent") === "true",
        },
        honeypot: str("website"),
        file: upload ? { name: upload.name, type: upload.type, size: upload.size, bytes: async () => new Uint8Array(await upload.arrayBuffer()) } : null,
        ip: clientIp(req),
      },
      lang,
    );

    if (!result.ok) {
      const headers = result.retryAfterMs ? { "retry-after": String(Math.ceil(result.retryAfterMs / 1000)) } : undefined;
      return json({ ok: false, error: result.error }, result.retryAfterMs ? 429 : 400, headers);
    }
    return json(result, 201);
  } catch (e) {
    console.error("careers apply failed", e instanceof Error ? e.name : "unknown");
    return json({ ok: false, error: publicError("", urlLang) }, 500);
  }
}
