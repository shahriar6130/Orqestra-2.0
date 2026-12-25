// Accounts for people applying through /jobs. They are Candidates, never Users: a separate cookie, a separate
// session table, and no path from one to the other. Email is proven by a link, and the password is chosen
// only after that proof, so nobody can take over an address they do not own.
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { compare, hash, hashSync } from "bcryptjs";
import { cookies } from "next/headers";
import { z } from "zod";
import { getEnv } from "@/env";
import { demoSite, DEMO_CANDIDATE_EMAIL } from "@/lib/demo-site";
import { publicPortalBase } from "@/server/public-portal-url";
import { MIN_PASSWORD, hashToken, newToken, passwordProblem } from "@/server/auth-tokens";
import { db } from "@/server/db";
import { emit } from "@/server/events";
import { sendMail } from "@/server/mail";
import { getOrganisation } from "@/server/org/setup";
import { isWebsiteActive } from "@/server/org/website";
import { emailKey, signInThrottle } from "@/server/throttle";

export const CANDIDATE_COOKIE = "orq_cand_v1";
export const CANDIDATE_SESSION_DAYS = 14;
export const CANDIDATE_LINK_HOURS = 24;
const KIND = "CANDIDATE";

const CLOSED = "The jobs website is closed for now. Please check back soon.";

export class CandidateAuthError extends Error {}

let dummy: string | undefined;
const dummyHash = () => (dummy ??= hashSync("not-a-real-password", 12));
const sign = (body: string) => createHmac("sha256", getEnv().AUTH_SECRET).update(`cand.${body}`).digest("base64url");
const sidHash = (sid: string) => createHash("sha256").update(sid).digest("hex");

export const SignUpSchema = z.object({
  name: z.string().trim().min(2, "Enter your full name.").max(120, "That name is too long."),
  email: z.string().trim().toLowerCase().max(254).pipe(z.email("Enter a valid email address.")),
});

async function sendLink(candidate: { id: string; email: string; name: string }, purpose: "verify" | "reset"): Promise<string> {
  const { raw, hash: h } = newToken();
  await db.loginToken.updateMany({ where: { candidateId: candidate.id, kind: KIND, usedAt: null }, data: { usedAt: new Date() } });
  await db.loginToken.create({ data: { kind: KIND, candidateId: candidate.id, tokenHash: h, expiresAt: new Date(Date.now() + CANDIDATE_LINK_HOURS * 3_600_000) } });
  const org = await getOrganisation();
  const company = org?.name ?? "Orqestra";
  const link = `${await publicPortalBase()}/jobs/verify?token=${raw}`;
  const first = candidate.name.split(" ")[0];
  const text = purpose === "verify"
    ? `Hello ${first},\n\nWelcome to ${company} Jobs. Open this link to confirm your email and choose a password:\n\n${link}\n\nIt works once and expires in ${CANDIDATE_LINK_HOURS} hours. If you did not ask for this, ignore this email.\n`
    : `Hello ${first},\n\nOpen this link to choose a new password for ${company} Jobs:\n\n${link}\n\nIt works once and expires in ${CANDIDATE_LINK_HOURS} hours. If you did not ask for this, ignore this email.\n`;
  await sendMail(candidate.email, purpose === "verify" ? `Confirm your email for ${company} Jobs` : `Reset your ${company} Jobs password`, text, { outbox: true });
  return link;
}

/** Always answers the same, so the form cannot be used to learn who has an account. */
export async function requestAccount(input: unknown, ip: string): Promise<{ ok: true; demoLink?: string } | { ok: false; error: string }> {
  if (!(await isWebsiteActive())) return { ok: false, error: CLOSED };
  const parsed = SignUpSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the details and try again." };
  if (signInThrottle.blocked(`jobs-signup:${ip}`)) return { ok: false, error: "Too many attempts. Wait a few minutes and try again." };
  signInThrottle.fail(`jobs-signup:${ip}`); // every request counts, successful or not
  const { name, email } = parsed.data;
  const existing = await db.candidate.findUnique({ where: { email } });
  if (existing?.email.endsWith("@anonymised.invalid")) return { ok: true };
  const candidate = existing ?? await db.candidate.create({ data: { name, email } });
  if (!existing) await emit(null, "candidate.registered", "Candidate", candidate.id);
  const link = await sendLink(candidate, candidate.passwordHash ? "reset" : "verify");
  // In the public demo there is no inbox to open: show the link on the page instead.
  return demoSite() ? { ok: true, demoLink: link } : { ok: true };
}

export async function requestReset(emailRaw: unknown, ip: string): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!(await isWebsiteActive())) return { ok: false, error: CLOSED };
  const email = z.string().trim().toLowerCase().max(254).pipe(z.email()).safeParse(emailRaw);
  if (!email.success) return { ok: false, error: "Enter a valid email address." };
  if (signInThrottle.blocked(`jobs-reset:${ip}`)) return { ok: false, error: "Too many attempts. Wait a few minutes and try again." };
  signInThrottle.fail(`jobs-reset:${ip}`);
  const c = await db.candidate.findUnique({ where: { email: email.data } });
  if (c && !c.email.endsWith("@anonymised.invalid")) await sendLink(c, c.passwordHash ? "reset" : "verify");
  return { ok: true };
}

export async function checkLink(raw: string): Promise<"ok" | "invalid"> {
  const t = await db.loginToken.findUnique({ where: { tokenHash: hashToken(raw) } });
  return t && t.kind === KIND && t.candidateId && !t.usedAt && t.expiresAt > new Date() ? "ok" : "invalid";
}

/** Uses the emailed link once: proves the address, sets the password, signs the person in. */
export async function completeLink(raw: string, password: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const problem = passwordProblem(password);
  if (problem) return { ok: false, error: problem };
  if (password.length > 200) return { ok: false, error: "That password is too long." };
  const passwordHash = await hash(password, 12);
  const candidateId = await db.$transaction(async (tx) => {
    const t = await tx.loginToken.findUnique({ where: { tokenHash: hashToken(raw) } });
    if (!t || t.kind !== KIND || !t.candidateId || t.usedAt || t.expiresAt <= new Date()) return null;
    const claimed = await tx.loginToken.updateMany({ where: { id: t.id, usedAt: null }, data: { usedAt: new Date() } });
    if (claimed.count !== 1) return null;
    await tx.candidate.update({ where: { id: t.candidateId }, data: { passwordHash, emailVerifiedAt: new Date() } });
    await tx.candidateSession.updateMany({ where: { candidateId: t.candidateId, revokedAt: null }, data: { revokedAt: new Date() } }); // a new password signs out old sessions
    return t.candidateId;
  });
  if (!candidateId) return { ok: false, error: "This link is not valid any more. Ask for a new one." };
  await startCandidateSession(candidateId);
  return { ok: true };
}

export async function signInCandidate(emailRaw: unknown, password: unknown, ip: string): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!(await isWebsiteActive())) return { ok: false, error: CLOSED };
  const email = typeof emailRaw === "string" ? emailRaw.trim().toLowerCase() : "";
  const generic = { ok: false as const, error: "That email and password do not match." };
  const keys = [emailKey(email), `jobs-ip:${ip}`];
  if (keys.some((k) => signInThrottle.blocked(k))) return { ok: false, error: "Too many attempts. Wait a few minutes and try again." };
  const c = email ? await db.candidate.findUnique({ where: { email }, select: { id: true, passwordHash: true, emailVerifiedAt: true } }) : null;
  // Always spend the hashing time so a missing account is not faster than a wrong password.
  const okPassword = await compare(typeof password === "string" ? password.slice(0, 200) : "", c?.passwordHash ?? dummyHash());
  if (!c || !c.passwordHash || !c.emailVerifiedAt || !okPassword) { keys.forEach((k) => signInThrottle.fail(k)); return generic; }
  keys.forEach((k) => signInThrottle.clear(k));
  await startCandidateSession(c.id);
  return { ok: true };
}

async function startCandidateSession(candidateId: string): Promise<void> {
  const sid = randomBytes(32).toString("base64url");
  const exp = Date.now() + CANDIDATE_SESSION_DAYS * 86_400_000;
  await db.candidateSession.deleteMany({ where: { candidateId, expiresAt: { lte: new Date() } } });
  await db.candidateSession.create({ data: { tokenHash: sidHash(sid), candidateId, expiresAt: new Date(exp) } });
  await db.candidate.update({ where: { id: candidateId }, data: { lastSignedInAt: new Date() } });
  const body = Buffer.from(JSON.stringify({ cid: candidateId, sid, exp })).toString("base64url");
  (await cookies()).set(CANDIDATE_COOKIE, `${body}.${sign(body)}`, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: CANDIDATE_SESSION_DAYS * 86400 });
}

/** The public demo's ready-made candidate. One click, no password; the account is put back in order each time. */
export async function signInDemoCandidate(): Promise<boolean> {
  if (!demoSite()) return false;
  const c = await db.candidate.findUnique({ where: { email: DEMO_CANDIDATE_EMAIL }, select: { id: true } });
  if (!c) return false;
  await db.candidate.update({ where: { id: c.id }, data: { emailVerifiedAt: new Date() } });
  await startCandidateSession(c.id);
  return true;
}

export type SignedInCandidate = { id: string; name: string; email: string };

export async function getCandidate(): Promise<SignedInCandidate | null> {
  try {
    const raw = (await cookies()).get(CANDIDATE_COOKIE)?.value;
    const [body, sig, extra] = (raw ?? "").split(".");
    if (!body || !sig || extra !== undefined) return null;
    const want = Buffer.from(sign(body)); const got = Buffer.from(sig);
    if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
    const p = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as { cid?: string; sid?: string; exp?: number };
    if (typeof p.cid !== "string" || typeof p.sid !== "string" || !Number.isFinite(p.exp) || (p.exp as number) <= Date.now()) return null;
    const row = await db.candidateSession.findUnique({ where: { tokenHash: sidHash(p.sid) }, include: { candidate: { select: { id: true, name: true, email: true, emailVerifiedAt: true } } } });
    if (!row || row.candidateId !== p.cid || row.revokedAt || row.expiresAt <= new Date() || !row.candidate.emailVerifiedAt || row.candidate.email.endsWith("@anonymised.invalid")) return null;
    return { id: row.candidate.id, name: row.candidate.name, email: row.candidate.email };
  } catch { return null; }
}

export async function signOutCandidate(): Promise<void> {
  const jar = await cookies();
  try {
    const [body] = (jar.get(CANDIDATE_COOKIE)?.value ?? "").split(".");
    const p = JSON.parse(Buffer.from(body ?? "", "base64url").toString("utf8")) as { sid?: string };
    if (typeof p.sid === "string") await db.candidateSession.updateMany({ where: { tokenHash: sidHash(p.sid) }, data: { revokedAt: new Date() } });
  } catch { /* nothing to revoke */ }
  jar.delete(CANDIDATE_COOKIE);
}

export { MIN_PASSWORD };
