// AI runtime (Plan 8.11, AI-20..22). Owner: Person B.
// runTask: daily cap -> breaker -> up to two attempts (timeout each) -> schema check -> one log row.
// Pages catch AiUnavailable and offer the manual path; nothing else on a critical path waits on a model.
import { db } from "@/server/db";
import { aiEnvironment, SetupConnectionsSchema } from "@/lib/setup-connections";
import { ZodError } from "zod";
import { aiSettingsEnv } from "@/server/ai-settings";
import { primeSettings } from "@/server/blobstore";
import { DEFAULT_DAILY_CAP, DEFAULT_TIMEZONE, dbStore, hashInput, startOfLocalDay, type AiStore } from "./log";
import { PROMPTS } from "./prompts";
import { providerFor, providerName } from "./providers";
import type { Provider, ProviderCall, ProviderResult, TaskName } from "./providers/types";
import { IN_SCHEMAS, OUT_SCHEMAS } from "./schemas";

export type { TaskName } from "./providers/types";

/** Thrown when a model task fails. Pages catch it and offer the manual path. */
export class AiUnavailable extends Error {
  constructor() {
    super("AI is unavailable; use the manual path");
    this.name = "AiUnavailable";
  }
}

type Env = Record<string, string | undefined>;

export const MAX_ATTEMPTS = 2; // first try plus one retry
const DEFAULT_TIMEOUT_MS = 20000;

// ---------- circuit breaker ----------

export type Breaker = {
  isOpen(): boolean;
  recordFailure(): void;
};

/** 5 failures within 60 s open the breaker for 60 s (AI-20). Counted per failed attempt. */
export function createBreaker(
  now: () => number = Date.now,
  opts: { threshold?: number; windowMs?: number; openMs?: number } = {},
): Breaker {
  const { threshold = 5, windowMs = 60000, openMs = 60000 } = opts;
  let failures: number[] = [];
  let openUntil = 0;
  return {
    isOpen: () => now() < openUntil,
    recordFailure() {
      const t = now();
      failures = failures.filter((f) => t - f < windowMs);
      failures.push(t);
      if (failures.length >= threshold) {
        openUntil = t + openMs;
        failures = [];
      }
    },
  };
}

const defaultBreaker = createBreaker();

/** For the "AI unavailable" banner (AI-23): true while the shared breaker is open. */
export const isBreakerOpen = () => defaultBreaker.isOpen();

// ---------- request building ----------

export function timeoutMs(env: Env = process.env, task?: TaskName): number {
  const n = Number(env.AI_TIMEOUT_MS);
  return Number.isFinite(n) && n > 0 ? n : providerName(env) === "ollama" && (task === "compile-agent" || task === "evaluate") ? 60000 : DEFAULT_TIMEOUT_MS;
}

const MODEL_VAR: Record<TaskName, string> = {
  "compile-agent": "AI_MODEL_COMPILE",
  evaluate: "AI_MODEL_EVALUATE",
  "draft-criteria": "AI_MODEL_CRITERIA",
  "interview-turn": "AI_MODEL_EVALUATE",
  "interview-assess": "AI_MODEL_EVALUATE",
  assistant: "AI_MODEL_EVALUATE",
};

/** Model per task from the environment (AI-01). Only the mock may run without one. */
export function modelFor(task: TaskName, env: Env = process.env): string {
  const m = env[MODEL_VAR[task]];
  if (m) return m;
  if (providerName(env) === "mock") return "mock";
  throw new Error(`${MODEL_VAR[task]} is not set`);
}

/** System prompt, user JSON, model and timeout. Temperature is always 0 (AI-06). */
export function buildCall(task: TaskName, input: unknown, env: Env = process.env): ProviderCall {
  return {
    task,
    system: PROMPTS[task].system,
    user: JSON.stringify(input),
    model: modelFor(task, env),
    timeoutMs: timeoutMs(env, task),
    temperature: 0,
  };
}

/** Removes ``` fences and any prose around the JSON object (AI-08). */
export function stripFences(text: string): string {
  const t = text.trim();
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(t);
  const body = fenced ? fenced[1] : t;
  if (body.startsWith("{") || body.startsWith("[")) return body;
  const a = body.indexOf("{");
  const b = body.lastIndexOf("}");
  return a >= 0 && b > a ? body.slice(a, b + 1) : body;
}

// Error text goes into AiCallLog, so it must never carry input or document text.
function safeError(e: unknown): string {
  if (e instanceof ZodError) return `schema: ${[...new Set(e.issues.map((i) => i.path.join(".") || "root"))].join(", ").slice(0, 150)}`;
  if (e instanceof SyntaxError) return "reply was not valid JSON";
  if (e instanceof Error) return e.message.slice(0, 150);
  return "unknown error";
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("timeout")), ms);
  });
  return Promise.race([p, timeout]).finally(() => clearTimeout(timer));
}

// ---------- runTask ----------

export type RunDeps = {
  provider?: Provider;
  store?: AiStore;
  breaker?: Breaker;
  env?: Env;
  now?: () => number;
};

/** True when today's logged calls have reached OrgPolicy.aiDailyCallCap. */
export async function isOverDailyCap(store: AiStore = dbStore, now: () => number = Date.now): Promise<boolean> {
  const { cap, timezone } = await store.policy();
  const used = await store.countSince(startOfLocalDay(now(), timezone));
  return used >= cap;
}

/** The environment AI calls use: the server settings, overridden by the AI service chosen at setup. */
async function effectiveEnv(env: Env = process.env): Promise<Env> {
  await primeSettings();
  const fromSettings = aiSettingsEnv(env); // a Super Admin's saved AI connection wins
  if (fromSettings) return fromSettings;
  const saved = await db.organisation.findFirst({ select: { aiConnection: true } });
  const config = SetupConnectionsSchema.safeParse(saved?.aiConnection);
  return config.success ? aiEnvironment(config.data, env) : env;
}

/** Issue #24: what the "Mock AI is active" notice must reflect, the same provider runTask uses. */
export async function activeAiProvider(): Promise<string> {
  return (await effectiveEnv()).AI_PROVIDER || "mock";
}

export async function runTask<T = unknown>(task: TaskName, input: unknown, deps: RunDeps = {}): Promise<T> {
  let env = deps.env ?? process.env;
  if (!deps.env && !deps.store && !deps.provider) env = await effectiveEnv(env);
  const now = deps.now ?? Date.now;
  const store = deps.store ?? dbStore;
  const breaker = deps.breaker ?? defaultBreaker;

  // A malformed request is a bug in the caller, not an outage: let it throw loudly.
  const parsedIn = IN_SCHEMAS[task].parse(input);

  if (await isOverDailyCap(store, now)) throw new AiUnavailable();
  if (breaker.isOpen()) throw new AiUnavailable();

  const started = now();
  const inputHash = hashInput(input);
  let model = "";
  let lastError = "";
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    if (attempt > 0 && breaker.isOpen()) break;
    let res: ProviderResult | undefined;
    try {
      const call = buildCall(task, parsedIn, env);
      model = call.model;
      res = await withTimeout((deps.provider ?? providerFor(env))(call), call.timeoutMs);
      const out = OUT_SCHEMAS[task].parse(JSON.parse(stripFences(res.text)));
      await log(store, {
        task,
        model,
        latencyMs: now() - started,
        tokensIn: res.tokensIn,
        tokensOut: res.tokensOut,
        schemaOk: true,
        inputHash,
      });
      return out as T;
    } catch (e) {
      lastError = safeError(e);
      breaker.recordFailure();
    }
  }
  await log(store, {
    task,
    model: model || "unknown",
    latencyMs: now() - started,
    tokensIn: 0,
    tokensOut: 0,
    schemaOk: false,
    inputHash,
    error: lastError,
  });
  throw new AiUnavailable();
}

// A log failure must never turn a good answer into a failure.
async function log(store: AiStore, row: Parameters<AiStore["record"]>[0]) {
  try {
    await store.record(row);
  } catch {
    // intentionally silent: logging is best-effort and must not carry data to the console
  }
}

export { DEFAULT_DAILY_CAP, DEFAULT_TIMEZONE };
