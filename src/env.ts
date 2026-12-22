import { databaseUrl } from "./server/database-config";
import { ownSecrets } from "./server/own-secrets";
import { z } from "zod";

// Plan 5.3 and Appendix A. Owner: Person A.
// The app refuses to start when a required value is missing (call getEnv()
// from server code; it is not evaluated at import time so tests and the
// static build do not need secrets).
export const envSchema = z.object({
  DATABASE_URL: z.string().url(),
  AUTH_SECRET: z.string().min(32),
  CRON_SECRET: z.string().min(24),
  APP_URL: z.string().url(),
  AI_PROVIDER: z.enum(["mock", "http", "anthropic", "ollama"]).default("mock"),
  AI_SERVICE_URL: z.preprocess((v) => (v === "" ? undefined : v), z.string().url().optional()),
  AI_SERVICE_TOKEN: z.string().optional(),
  AI_TIMEOUT_MS: z.coerce.number().int().positive().default(20000),
  AI_MODEL_COMPILE: z.string().optional(),
  AI_MODEL_EVALUATE: z.string().optional(),
  AI_MODEL_CRITERIA: z.string().optional(),
  // Email goes out through Brevo's API (no SMTP). The key can also be saved in Settings → Email.
  BREVO_API_KEY: z.string().optional(),
  MAIL_FROM: z.string().optional(),
  // Optional split of one app into two addresses: staff on WORK_HOST (work.company.com), everyone else on PUBLIC_HOST (company.com, /jobs).
  WORK_HOST: z.string().optional(),
  PUBLIC_HOST: z.string().optional(),
  // Optional single sign-on through any OpenID Connect provider (FR-M22-01). All three set means the sign-in page offers it.
  OIDC_ISSUER: z.preprocess((v) => (v === "" ? undefined : v), z.string().url().optional()),
  OIDC_CLIENT_ID: z.string().optional(),
  OIDC_CLIENT_SECRET: z.string().optional(),
  OIDC_NAME: z.string().optional(),
  STORAGE_DRIVER: z.enum(["local", "s3", "db"]).default("local"),
});

export type Env = z.infer<typeof envSchema>;

let cached: Env | undefined;

export function getEnv(): Env {
  if (!cached) {
    const e = process.env;
    const own = !e.AUTH_SECRET || !e.CRON_SECRET ? ownSecrets() : {}; // only reads or creates the file when something is missing
    const parsed = envSchema.safeParse({ ...own, ...Object.fromEntries(Object.entries(e).filter(([, v]) => v)), DATABASE_URL: databaseUrl() });
    if (!parsed.success) {
      const names = parsed.error.issues.map((i) => i.path.join(".")).join(", ");
      throw new Error(`Missing or invalid environment: ${names}`);
    }
    cached = parsed.data;
  }
  return cached;
}
