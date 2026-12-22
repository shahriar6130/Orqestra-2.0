import { profileInput } from "./audience-policy";
import { ADMIN_ROLES } from "@/lib/roles";
import { db } from "@/server/db";
import { requireRole } from "@/server/guard";

const fields = {
  id: true, name: true, email: true, phone: true, passwordHash: true,
  applications: { orderBy: { createdAt: "desc" }, select: { id: true, stage: true, job: { select: { title: true } } } },
} as const;

// A Jobs signup can be waiting for email verification. Do not include imported applicants.
async function audienceScope(id?: string) {
  const pending = await db.$queryRaw<{ id: string }[]>`
    SELECT c.id FROM "Candidate" c WHERE c."passwordHash" IS NULL
    AND (${id ?? null}::text IS NULL OR c.id = ${id ?? null})
    AND EXISTS (SELECT 1 FROM "Event" e WHERE e.verb = 'candidate.registered'
      AND e."subjectType" = 'Candidate' AND e."subjectId" = c.id)`;
  return {
    NOT: { email: { endsWith: "@anonymised.invalid" } },
    OR: [
      { lastSignedInAt: { not: null }, emailVerifiedAt: { not: null } },
      { id: { in: pending.map(row => row.id) }, passwordHash: null },
    ],
  };
}

export async function listAudience(query: string, page: number) {
  await requireRole(...ADMIN_ROLES);
  const q = (typeof query === "string" ? query : "").trim().slice(0, 120);

  const where = { AND: [await audienceScope()], ...(q ? { OR: [{ name: { contains: q, mode: "insensitive" as const } }, { email: { contains: q, mode: "insensitive" as const } }] } : {}) };
  const total = await db.candidate.count({ where });
  const pageSize = 25;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const current = Number.isSafeInteger(page) ? Math.max(1, Math.min(page, pages)) : 1;
  const rows = await db.candidate.findMany({
    where, orderBy: [{ lastSignedInAt: "desc" }, { id: "asc" }],
    skip: (current - 1) * pageSize, take: pageSize, select: { id: true, name: true },
  });
  return { rows, total, page: current, pages };
}

export async function getAudienceMember(id: string) {
  if (typeof id !== "string" || !id.trim()) return null;
  await requireRole(...ADMIN_ROLES);
  const row = await db.candidate.findFirst({ where: { ...await audienceScope(id), id }, select: fields });
  if (!row) return null;
  const { passwordHash, ...person } = row;
  return { ...person, needsPassword: !passwordHash };
}

export async function updateAudienceMember(id: string, input: unknown) {
  if (typeof id !== "string" || !id.trim()) return false;
  const actor = await requireRole(...ADMIN_ROLES);
  const profile = profileInput.safeParse(input);
  if (!profile.success) return false;
  const visible = await audienceScope(id);
  return db.$transaction(async tx => {
    const result = await tx.candidate.updateMany({ where: { ...visible, id }, data: profile.data });
    if (result.count > 1) throw new Error("Audience update matched multiple candidates");
    if (result.count === 0) return false;
    await tx.event.create({ data: { actorId: actor.id, verb: "candidate.updated", subjectType: "Candidate", subjectId: id } });
    return true;
  });
}
