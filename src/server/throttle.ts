// Server-side rate limiting and throttling (FR-M1-05, NFR-05).
// Built on the pure sliding-window engine in @/lib/throttle with process-wide
// singletons and bounded key storage so memory stays flat under load.
import { headers } from "next/headers";
import { createSlidingThrottle, type SlidingThrottle } from "@/lib/throttle";

export const WINDOW_MS = 15 * 60 * 1000;
export const MAX_FAILURES = 5;

export type Throttle = {
  /** True when this key has already used up its failures, so the attempt should be refused. */
  blocked(key: string): boolean;
  /** Record one failed attempt. */
  fail(key: string): void;
  /** Forget a key after a successful sign-in. */
  clear(key: string): void;
};

export function createThrottle(now: () => number = Date.now): Throttle {
  const inner = createSlidingThrottle({ limit: MAX_FAILURES, windowMs: WINDOW_MS, now });
  return {
    blocked: (key) => !inner.check(key).allowed,
    fail: (key) => inner.record(key),
    clear: (key) => inner.clear(key),
  };
}

type ThrottlePool = {
  signIn: Throttle;
  token: SlidingThrottle;
  oidc: SlidingThrottle;
  feed: SlidingThrottle;
  exportApi: SlidingThrottle;
  heavyAction: SlidingThrottle;
};

/** Shared throttles for this server process (preserved across Next dev HMR). */
const g = globalThis as unknown as { __orqThrottles?: ThrottlePool };
const pool: ThrottlePool = (g.__orqThrottles ??= {
  signIn: createThrottle(),
  token: createSlidingThrottle({ limit: 10, windowMs: WINDOW_MS }),
  oidc: createSlidingThrottle({ limit: 30, windowMs: 60_000 }),
  feed: createSlidingThrottle({ limit: 60, windowMs: 60_000 }),
  exportApi: createSlidingThrottle({ limit: 20, windowMs: 60_000 }),
  heavyAction: createSlidingThrottle({ limit: 12, windowMs: 60_000 }),
});

export const signInThrottle: Throttle = pool.signIn;
export const tokenThrottle: SlidingThrottle = pool.token;
export const oidcThrottle: SlidingThrottle = pool.oidc;
export const feedThrottle: SlidingThrottle = pool.feed;
export const exportThrottle: SlidingThrottle = pool.exportApi;
export const heavyActionThrottle: SlidingThrottle = pool.heavyAction;

export const emailKey = (email: string) => `email:${email.trim().toLowerCase()}`;
export const ipKey = (ip: string) => `ip:${ip}`;

/** Extract the forwarded client IP when available, or null for direct/local calls. */
export function requestIp(headerStore: Pick<Headers, "get">): string | null {
  // Only an address a trusted proxy wrote counts: a client can put anything in the first x-forwarded-for entry.
  // Vercel sets x-vercel-forwarded-for itself. Behind your own proxy, TRUSTED_PROXY_HOPS (default 1) says how many
  // addresses at the end of x-forwarded-for were added by proxies you run; the one just before them is the client.
  const platform = headerStore.get("x-vercel-forwarded-for")?.split(",")[0]?.trim();
  if (platform) return platform;
  const chain = headerStore.get("x-forwarded-for")?.split(",").map((x) => x.trim()).filter(Boolean) ?? [];
  const hops = Math.max(1, Number(process.env.TRUSTED_PROXY_HOPS) || 1);
  if (chain.length) return chain[Math.max(0, chain.length - hops)];
  const real = headerStore.get("x-real-ip")?.trim();
  return real || null;
}

/** Resolve the caller IP inside a Server Action without failing outside request scope. */
export async function actionIp(): Promise<string> {
  try {
    return requestIp(await headers()) ?? "local";
  } catch {
    return "local";
  }
}

export function tooManyResponse(retryAfterMs: number, message = "Too many requests. Please wait a moment and try again."): Response {
  return Response.json(
    { error: message, retryAfterMs },
    { status: 429, headers: { "retry-after": String(Math.max(1, Math.ceil(retryAfterMs / 1000))) } },
  );
}
