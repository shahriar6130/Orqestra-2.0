// Revocable, signed 12-hour sessions. Only a hash of the random session ID is stored.
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { getEnv } from "@/env";
import { isRole, type RoleName } from "@/lib/roles";
import { dbForWorkspace } from "@/server/db";
import { forget, remember } from "@/server/memo";
import { demoEnabled, getWorkspace, type Workspace } from "@/server/workspace";
import type { PrismaClient } from "@prisma/client";

export const SESSION_COOKIE = "orq_session_v3";
const sessionCookie = () => process.env.NODE_ENV === "development" && process.env.ORQESTRA_DEV_LOGIN === "1" ? "orq_dev_session_v3" : SESSION_COOKIE;
export const SESSION_HOURS = 12;
const SESSION_CHECK_MS = 5_000;
export type SessionPayload = { uid: string; role: RoleName; locale: string; ws: Workspace; exp: number; sid: string; version: number };
export type SessionUser = { id: string; role: RoleName; locale: string; authVersion: number };
const b64 = (s: string) => Buffer.from(s, "utf8").toString("base64url");
const sign = (body: string, secret: string) => createHmac("sha256", secret).update(body).digest("base64url");
const sessionHash = (sid: string) => createHash("sha256").update(sid).digest("hex");

export function signSession(p: SessionPayload, secret: string): string {
  const body = b64(JSON.stringify(p));
  return `${body}.${sign(body, secret)}`;
}

export function verifySession(token: string | undefined, secret: string, now = Date.now()): SessionPayload | null {
  if (!token) return null;
  const [body, sig, extra] = token.split(".");
  if (!body || !sig || extra !== undefined) return null;
  const expected = Buffer.from(sign(body, secret));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const p = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as SessionPayload;
    if (!isRole(p.role) || typeof p.uid !== "string" || !p.uid || typeof p.locale !== "string" ||
        (p.ws !== "real" && p.ws !== "demo") || !Number.isFinite(p.exp) || p.exp <= now ||
        typeof p.sid !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(p.sid) || !Number.isSafeInteger(p.version) || p.version < 0) return null;
    return p;
  } catch { return null; }
}

/** Issue only if the account still matches the credentials/identity that were verified. */
export async function issueSession(user: SessionUser, ws: Workspace, secret: string, client: PrismaClient = dbForWorkspace(ws)): Promise<string> {
  const exp = Date.now() + SESSION_HOURS * 3_600_000;
  const sid = randomBytes(32).toString("base64url");
  await client.$transaction(async (tx) => {
    const current = await tx.user.updateMany({
      where: { id: user.id, role: user.role, authVersion: user.authVersion, active: true, onboardingPending: false },
      data: { authVersion: { increment: 0 } },
    });
    if (current.count !== 1) throw new Error("Account changed during sign-in");
    await tx.authSession.deleteMany({ where: { userId: user.id, expiresAt: { lte: new Date() } } });
    await tx.authSession.create({ data: { tokenHash: sessionHash(sid), userId: user.id, authVersion: user.authVersion, expiresAt: new Date(exp) } });
  });
  return signSession({ uid: user.id, role: user.role, locale: user.locale, ws, exp, sid, version: user.authVersion }, secret);
}

async function setCookie(token: string, maxAge: number) {
  (await cookies()).set(sessionCookie(), token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge });
}

export async function startSession(user: SessionUser): Promise<void> {
  await setCookie(await issueSession(user, getWorkspace(), getEnv().AUTH_SECRET), SESSION_HOURS * 3600);
}

export type SessionAccount = { id: string; name: string; email: string; role: RoleName; locale: string; employee: { title: string | null } | null };

/**
 * Checks the session cookie against the database and returns the payload together with the signed-in person.
 * One query (a join), because every extra round trip is felt on every page when the database is far away.
 */
export async function readSessionAccount(): Promise<{ payload: SessionPayload; user: SessionAccount } | null> {
  try {
    const token = (await cookies()).get(sessionCookie())?.value;
    const p = verifySession(token, getEnv().AUTH_SECRET);
    if (!p || p.ws !== getWorkspace()) return null;
    // Kept for a few seconds, so clicking through tabs does not ask the database "is this session still valid" every time.
    // Signing out clears it at once; a revoked session or changed role is noticed within SESSION_CHECK_MS.
    const row = await remember(`session:${p.sid}`, SESSION_CHECK_MS, () => dbForWorkspace(p.ws).authSession.findUnique({
      where: { tokenHash: sessionHash(p.sid) },
      relationLoadStrategy: "join",
      include: { user: { select: { id: true, name: true, email: true, locale: true, active: true, onboardingPending: true, role: true, authVersion: true, employee: { select: { title: true } } } } },
    }));
    if (!row || row.userId !== p.uid || row.revokedAt || row.expiresAt.getTime() !== p.exp || row.expiresAt.getTime() <= Date.now() ||
        row.authVersion !== p.version || row.user.authVersion !== p.version || !row.user.active || row.user.onboardingPending || row.user.role !== p.role) return null;
    const { id, name, email, locale, role, employee } = row.user;
    return { payload: p, user: { id, name, email, locale, role: role as RoleName, employee } };
  } catch { return null; }
}

export async function readSession(): Promise<SessionPayload | null> {
  return (await readSessionAccount())?.payload ?? null;
}

export async function updateSessionLocale(locale: string): Promise<void> {
  const p = await readSession();
  if (!p) throw new Error("Session unavailable");
  await setCookie(signSession({ ...p, locale }, getEnv().AUTH_SECRET), Math.max(0, Math.floor((p.exp - Date.now()) / 1000)));
}

export async function endSession(): Promise<void> {
  const jar = await cookies();
  const p = verifySession(jar.get(sessionCookie())?.value, getEnv().AUTH_SECRET);
  if (p) forget(`session:${p.sid}`);
  try {
    if (p && (p.ws === "real" || demoEnabled())) await dbForWorkspace(p.ws).authSession.updateMany({ where: { tokenHash: sessionHash(p.sid), userId: p.uid, revokedAt: null }, data: { revokedAt: new Date() } });
  } finally { jar.delete(sessionCookie()); }
}
