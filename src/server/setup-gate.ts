// First-run setup on a public server must be done by the person who runs it, not by the first visitor.
// Rule: in production, when SETUP_KEY is set (or the host is Vercel, which is always public), /setup and
// /work/setup ask for that key first. Local development and a local office installation are not asked.
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { getEnv } from "@/env";
import { isLocalSetup } from "@/server/office-bootstrap";
import { actionIp, signInThrottle } from "@/server/throttle";

const COOKIE = "orq_setup_unlock";
const HOURS = 2;

export type SetupGate = "open" | "needs-key" | "no-key-configured";

// Every production server is locked until SETUP_KEY is set, unless setup runs on this computer. An install with no key must not
// be claimable by the first visitor who finds it.
const required = () => process.env.NODE_ENV === "production";
const sign = (exp: number) => createHmac("sha256", getEnv().AUTH_SECRET).update(`setup.${exp}`).digest("base64url");
const same = (a: string, b: string) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };

export async function setupGate(): Promise<SetupGate> {
  if (!required() || (await isLocalSetup())) return "open";
  if (!process.env.SETUP_KEY) return "no-key-configured";
  const v = (await cookies()).get(COOKIE)?.value ?? "";
  const [exp, sig] = v.split(".");
  return exp && sig && Number(exp) > Date.now() && same(sig, sign(Number(exp))) ? "open" : "needs-key";
}

export async function unlockSetup(key: unknown): Promise<{ ok: true } | { ok: false; error: string }> {
  const secret = process.env.SETUP_KEY;
  if (!secret) return { ok: false, error: "Setup is locked until SETUP_KEY is set on the server." };
  const bucket = `setup-key:${await actionIp()}`;
  const all = "setup-key:all"; // so many different addresses cannot be used to guess the key
  if (signInThrottle.blocked(bucket) || signInThrottle.blocked(all)) return { ok: false, error: "Too many attempts. Wait a few minutes and try again." };
  if (typeof key !== "string" || !same(createHmac("sha256", "k").update(key).digest("hex"), createHmac("sha256", "k").update(secret).digest("hex"))) {
    signInThrottle.fail(bucket);
    signInThrottle.fail(all);
    return { ok: false, error: "That setup key is not correct." };
  }
  signInThrottle.clear(bucket);
  const exp = Date.now() + HOURS * 3_600_000;
  (await cookies()).set(COOKIE, `${exp}.${sign(exp)}`, { httpOnly: true, sameSite: "lax", secure: true, path: "/", maxAge: HOURS * 3600 });
  return { ok: true };
}
